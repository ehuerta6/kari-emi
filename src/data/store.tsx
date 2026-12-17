import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TAXONOMIES,
  MEMBERS,
  PREFERENCE_CATEGORY_LABELS,
  SUBJECT_KIND_LABELS,
  type AppDataState,
  type EventRecord,
  type GeocodeSource,
  type MemberId,
  type MemberProfile,
  type PhotoEntityType,
  type PhotoRecord,
  type PlaceLocation,
  type PreferenceRecord,
  type ReviewBucket,
  type ReviewRecord,
  type SubjectRecord,
  type TagRecord,
  type TaxonomyGroupKey,
  type TaxonomyRecord,
  type WishlistRecord,
} from '../types/domain';
import { isLocalDemoMode, supabase } from '../lib/supabase';
import { geocodeSequentially } from '../lib/geocode';
import { carryCoordinates, hasCoordinates, locationsNeedingGeocode } from '../utils/coordinates';
import {
  MAX_ENTITY_PHOTOS,
  createSignedPhotoUrlMap,
  cleanupPendingPhotoDeletions,
  discardProfileAvatarFile,
  getEntityPhotoPath,
  uploadEntityPhotoFile,
  uploadProfileAvatarFile,
  validatePhotoFile,
} from '../lib/storage';
import { getTodayLocalDate } from '../utils/dates';
import { applyLocalSubjectMerge, canMergeSubjects } from '../utils/duplicateMerge';
import type { OutingSaveInput } from '../utils/outingFlow';
import { INITIAL_MOCK_DATA } from './mockData';
import { createSessionLoadScope } from './sessionLoadScope';
import { applyTagChange } from './tagChanges';
import {
  mapEventRows,
  mapLocationsBySubject,
  mapMemberProfiles,
  mapPhotosByEntity,
  mapPreferenceRows,
  mapReviewRows,
  mapSubjectRows,
  mapTaxonomies,
  mapWishlistRows,
  type DbEntityPhotoRow,
  type DbEventRow,
  type DbMemberRow,
  type DbPlaceLocationRow,
  type DbPreferenceRow,
  type DbReviewRow,
  type DbSubjectRow,
  type DbTaxonomyRow,
  type DbWishlistRow,
} from './supabaseMappers';

const STORAGE_KEY = 'kari_emi_mvp_data_en_v7';
const SESSION_KEY = 'kari_emi_mvp_session_v1';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizePlaceLocations(
  locations?: PlaceLocation[],
  fallbackLocation?: string
): PlaceLocation[] {
  if (Array.isArray(locations)) {
    return locations
      .map((loc) => ({
        id: loc.id?.trim() || uid('loc'),
        label: loc.label?.trim() || undefined,
        address: loc.address.trim(),
        sortOrder: loc.sortOrder,
        lat: loc.lat,
        lng: loc.lng,
        geocodeSource: loc.geocodeSource,
        geocodedAddress: loc.geocodedAddress,
      }))
      .filter((loc) => loc.address.length > 0)
      .map((loc, idx) => ({ ...loc, sortOrder: idx }));
  }
  const cleanFallback = fallbackLocation?.trim();
  if (cleanFallback) {
    return [{ id: uid('loc'), address: cleanFallback, sortOrder: 0 }];
  }
  return [];
}

function loadLocalMockData(): AppDataState {
  if (!isLocalDemoMode) {
    return { events: [], subjects: [], reviews: [], preferences: [], wishlist: [], tags: [] };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDataState;
      if (parsed && Array.isArray(parsed.events) && Array.isArray(parsed.tags)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to seed data
  }
  return INITIAL_MOCK_DATA;
}

function loadLocalSession(): MemberId | null {
  if (!isLocalDemoMode) return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw === 'kari' || raw === 'emi') return raw;
  } catch {
    // ignore
  }
  return null;
}

export const PASSWORD_RESET_PATH = '/reset-password';

type EntityTagType = 'event' | 'subject' | 'review' | 'preference' | 'wishlist';

export interface StoreContextValue {
  data: AppDataState;
  profiles: Record<MemberId, MemberProfile>;
  currentUserId: MemberId | null;
  authLoading: boolean;
  dataLoading: boolean;
  recoveringPassword: boolean;
  changeRecoveredPassword: (password: string) => Promise<string | null>;
  isLocalDemo: boolean;
  isBackendConfigured: boolean;
  syncError: string | null;
  placeLocationsLoaded: boolean;
  refreshData: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  quickLogin: (memberId: MemberId) => void;
  logout: () => Promise<void>;
  switchMember: (memberId: MemberId) => void;
  updateProfile: (
    memberId: MemberId,
    patch: {
      name: string;
      shortBio?: string;
      birthday?: string;
      phoneNumber?: string;
      avatarFile?: File | null;
      accentColor?: string;
      bannerColor?: string;
    }
  ) => Promise<{ ok: true } | { ok: false; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  resetDemoData: () => void;

  // Events
  createEvent: (
    input: Omit<EventRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<EventRecord | null>;
  saveOuting: (input: OutingSaveInput) =>
    Promise<'saved' | 'rejected' | 'unknown'>;
  updateEvent: (
    id: string,
    patch: Partial<Omit<EventRecord, 'id' | 'createdBy' | 'createdAt' | 'itemIds'>>,
    removeItems?: string[]
  ) => Promise<boolean>;
  toggleEventStatus: (id: string) => Promise<boolean>;
  deleteEvent: (id: string) => Promise<boolean>;

  // Subjects
  createSubject: (
    input: Omit<SubjectRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<SubjectRecord | null>;
  updateSubject: (
    id: string,
    patch: Partial<Omit<SubjectRecord, 'id' | 'createdBy' | 'createdAt'>>
  ) => Promise<boolean>;
  deleteSubject: (id: string) => Promise<boolean>;
  mergeSubjects: (keepId: string, dropId: string) => Promise<boolean>;
  /** Geocodes every saved place location that has no map pin yet. */
  locateMissingPins: () => Promise<{ located: number; notFound: number; unavailable: number }>;

  // Photos (Events & Subjects, max 3 per entity)
  addEntityPhoto: (
    entityType: PhotoEntityType,
    entityId: string,
    file: File,
    caption?: string
  ) => Promise<{ ok: boolean; error?: string; photo?: PhotoRecord }>;
  deleteEntityPhoto: (
    entityType: PhotoEntityType,
    entityId: string,
    photoId: string
  ) => Promise<boolean>;

  // Reviews
  createReview: (
    input: Omit<ReviewRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<ReviewRecord | null>;
  updateReview: (
    id: string,
    patch: Partial<Omit<ReviewRecord, 'id' | 'createdBy' | 'createdAt'>>
  ) => Promise<boolean>;
  deleteReview: (id: string) => Promise<boolean>;

  // Preferences
  createPreference: (
    input: Omit<PreferenceRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<PreferenceRecord | null>;
  updatePreference: (
    id: string,
    patch: Partial<Omit<PreferenceRecord, 'id' | 'createdBy' | 'createdAt'>>
  ) => Promise<boolean>;
  deletePreference: (id: string) => Promise<boolean>;

  // Wishlist
  createWishlist: (
    input: Omit<WishlistRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<WishlistRecord | null>;
  updateWishlist: (
    id: string,
    patch: Partial<Omit<WishlistRecord, 'id' | 'createdBy' | 'createdAt'>>
  ) => Promise<boolean>;
  deleteWishlist: (id: string) => Promise<boolean>;

  // Tags
  createTag: (name: string) => Promise<TagRecord | null>;
  renameTag: (id: string, name: string) => Promise<{ ok: boolean; mergedInto?: string }>;
  deleteTag: (id: string) => Promise<boolean>;

  // Dynamic Types & Categories (Taxonomies)
  taxonomies: TaxonomyRecord[];
  subjectTypes: TaxonomyRecord[];
  preferenceCategories: TaxonomyRecord[];
  getSubjectTypeLabel: (slug: string) => string;
  getPreferenceCategoryLabel: (slug: string) => string;
  getSubjectReviewBucket: (slug?: string) => ReviewBucket;
  createTaxonomy: (
    groupKey: TaxonomyGroupKey,
    label: string,
    reviewBucket?: ReviewBucket
  ) => Promise<TaxonomyRecord | null>;
  updateTaxonomy: (
    id: string,
    patch: { label: string; reviewBucket?: ReviewBucket }
  ) => Promise<boolean>;
  deleteTaxonomy: (id: string) => Promise<boolean>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppDataState>(loadLocalMockData);
  const [currentUserId, setCurrentUserId] = useState<MemberId | null>(loadLocalSession);
  const [authLoading, setAuthLoading] = useState<boolean>(Boolean(supabase));
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [sessionLoads] = useState(createSessionLoadScope);
  const [remoteSnapshots] = useState(createSessionLoadScope);
  const [recoveringPassword, setRecoveringPassword] = useState(
    () => window.location.pathname === PASSWORD_RESET_PATH
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [placeLocationsLoaded, setPlaceLocationsLoaded] = useState(isLocalDemoMode);
  const authUserIdRef = useRef<string | null>(null);
  const lastRemoteLoadAtRef = useRef<number>(0);
  const signedUrlCacheRef = useRef<Map<string, { url: string; expiresAt: number }>>(new Map());

  const loadRemoteData = useCallback(async (authUserId: string, isSessionCurrent: () => boolean) => {
    if (!supabase || !isSessionCurrent()) return false;
    remoteSnapshots.invalidate();
    const isLatestSnapshot = remoteSnapshots.capture();
    const isCurrent = () => isSessionCurrent() && isLatestSnapshot();
    setSyncError(null);

    const [
      membersRes,
      tagsRes,
      subjectsRes,
      eventsRes,
      itemsRes,
      reviewsRes,
      preferencesRes,
      wishlistRes,
      entityTagsRes,
      taxonomiesRes,
      placeLocationsRes,
      entityPhotosRes,
    ] = await Promise.all([
      supabase
        .from('members')
        .select('id, auth_user_id, name, email, short_bio, birthday, phone_number, avatar_url, accent_color, banner_style'),
      supabase.from('tags').select('id, name').order('name'),
      supabase.from('subjects').select('*').order('updated_at', { ascending: false }),
      supabase.from('events').select('*').order('date', { ascending: false, nullsFirst: false }),
      supabase.from('event_items').select('event_id,subject_id'),
      supabase.from('reviews').select('*').order('date', { ascending: false }),
      supabase.from('preferences').select('*').order('updated_at', { ascending: false }),
      supabase.from('wishlist').select('*').order('updated_at', { ascending: false }),
      supabase.from('entity_tags').select('entity_type, entity_id, tag_id'),
      supabase.from('app_taxonomies').select('*').order('sort_order', { ascending: true }),
      supabase
        .from('place_locations')
        .select('id, subject_id, label, address, sort_order, lat, lng, geocode_source, geocoded_address', {
          count: 'exact',
        })
        .order('sort_order', { ascending: true }),
      supabase
        .from('entity_photos')
        .select('id, entity_type, entity_id, storage_path, caption, sort_order, created_by, created_at', {
          count: 'exact',
        })
        .order('sort_order', { ascending: true }),
    ]);

    if (!isCurrent()) return false;
    let memberRows: DbMemberRow[];
    if (membersRes.error) {
      const errCode = (membersRes.error as { code?: string } | null)?.code;
      if (errCode === '42703') {
        const fallback = await supabase
          .from('members')
          .select('id, auth_user_id, name, email, short_bio');
        if (!isCurrent()) return false;
        if (fallback.error) {
          setSyncError('Could not verify your account. Try signing in again.');
          return false;
        }
        memberRows = (fallback.data ?? []) as DbMemberRow[];
      } else {
        setSyncError('Could not verify your account. Try signing in again.');
        return false;
      }
    } else {
      memberRows = (membersRes.data ?? []) as DbMemberRow[];
    }
    const matched = memberRows.find((m) => m.auth_user_id === authUserId);
    if (!matched || (matched.id !== 'kari' && matched.id !== 'emi')) {
      setSyncError('This is a private space for Kari and Emi only.');
      await supabase.auth.signOut({ scope: 'local' });
      return false;
    }

    if (
      [tagsRes, subjectsRes, eventsRes, itemsRes, reviewsRes, preferencesRes, wishlistRes, entityTagsRes].some(
        (result) => result.error
      )
    ) {
      setSyncError('Could not load your shared cards. Try signing in again.');
      return false;
    }

    const tagLookup = new Map<string, string[]>();
    for (const row of entityTagsRes.data ?? []) {
      const key = `${row.entity_type}:${row.entity_id}`;
      const list = tagLookup.get(key) ?? [];
      list.push(row.tag_id);
      tagLookup.set(key, list);
    }

    const locationsComplete =
      !placeLocationsRes.error &&
      placeLocationsRes.data !== null &&
      placeLocationsRes.count === placeLocationsRes.data.length;

    const locationsBySubject =
      locationsComplete && placeLocationsRes.data
        ? mapLocationsBySubject(placeLocationsRes.data as DbPlaceLocationRow[])
        : new Map<string, PlaceLocation[]>();

    const photoErrCode = (entityPhotosRes.error as { code?: string } | null)?.code;
    const photosComplete = !entityPhotosRes.error &&
      entityPhotosRes.data !== null &&
      entityPhotosRes.count === entityPhotosRes.data.length;
    const photoQueryFailed = !photosComplete && photoErrCode !== '42P01' && photoErrCode !== 'PGRST205';
    const photoRows =
      photosComplete && entityPhotosRes.data
        ? (entityPhotosRes.data as DbEntityPhotoRow[])
        : [];
    const avatarPaths = memberRows
      .map((m) => m.avatar_url)
      .filter((p): p is string => Boolean(p && p.startsWith('avatar/')));
    const allStoragePaths = [...photoRows.map((p) => p.storage_path), ...avatarPaths];
    const nowMs = Date.now();
    const signedUrlMap = new Map<string, string>();
    const missingPaths: string[] = [];
    for (const path of allStoragePaths) {
      const cached = signedUrlCacheRef.current.get(path);
      if (cached && cached.expiresAt > nowMs) {
        signedUrlMap.set(path, cached.url);
      } else {
        missingPaths.push(path);
      }
    }
    let signedUrlFailed = false;
    if (missingPaths.length > 0) {
      const fresh = await createSignedPhotoUrlMap(missingPaths);
      signedUrlFailed = fresh.hadError;
      const expiresAt = Date.now() + 40 * 60 * 1000;
      for (const [path, url] of fresh.urls.entries()) {
        signedUrlCacheRef.current.set(path, { url, expiresAt });
        signedUrlMap.set(path, url);
      }
    }
    if (!isCurrent()) return false;
    if (photoQueryFailed || signedUrlFailed) {
      setSyncError('Could not load photos. Some images may be temporarily unavailable.');
    }
    const photosByEntity = mapPhotosByEntity(photoRows, signedUrlMap);

    setPlaceLocationsLoaded(locationsComplete);
    setData((previous) => {
      if (photoQueryFailed) {
        for (const event of previous.events) {
          if (event.photos) photosByEntity.set(`event:${event.id}`, event.photos);
        }
        for (const subject of previous.subjects) {
          if (subject.photos) photosByEntity.set(`subject:${subject.id}`, subject.photos);
        }
      }
      return {
        profiles: mapMemberProfiles(memberRows, signedUrlMap),
        taxonomies: mapTaxonomies(
          (taxonomiesRes.data as DbTaxonomyRow[] | null) ?? null,
          Boolean(taxonomiesRes.error)
        ),
        tags: (tagsRes.data ?? []).map((t) => ({ id: t.id, name: t.name })),
        subjects: mapSubjectRows(
          (subjectsRes.data ?? []) as DbSubjectRow[],
          tagLookup,
          locationsBySubject,
          locationsComplete,
          photosByEntity
        ),
        events: mapEventRows((eventsRes.data ?? []) as DbEventRow[], tagLookup, photosByEntity)
          .map(event => ({
            ...event,
            itemIds: (itemsRes.data ?? []).filter(row => row.event_id === event.id).map(row => row.subject_id),
          })),
        reviews: mapReviewRows((reviewsRes.data ?? []) as DbReviewRow[], tagLookup),
        preferences: mapPreferenceRows((preferencesRes.data ?? []) as DbPreferenceRow[], tagLookup),
        wishlist: mapWishlistRows((wishlistRes.data ?? []) as DbWishlistRow[], tagLookup),
      };
    });
    if (!photoQueryFailed && !signedUrlFailed) {
      lastRemoteLoadAtRef.current = Date.now();
    }
    setCurrentUserId(matched.id);
    void cleanupPendingPhotoDeletions();
    return true;
  }, [remoteSnapshots]);

  // Subscribe to Supabase Auth session when configured
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;
    let loadingOrLoadedId: string | undefined;
    let pending: number | undefined;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') setRecoveringPassword(true);

      const userId = session?.user.id;
      authUserIdRef.current = userId ?? null;
      if (!userId) {
        sessionLoads.invalidate();
        signedUrlCacheRef.current.clear();
        window.clearTimeout(pending);
        loadingOrLoadedId = undefined;
        setCurrentUserId(null);
        setPlaceLocationsLoaded(false);
        setData(loadLocalMockData());
        setAuthLoading(false);
        setDataLoading(false);
        return;
      }
      if (userId === loadingOrLoadedId) return;

      loadingOrLoadedId = userId;
      sessionLoads.invalidate();
      const isCurrent = sessionLoads.capture();
      window.clearTimeout(pending);
      setCurrentUserId(null);
      setPlaceLocationsLoaded(false);
      setData(loadLocalMockData());
      setAuthLoading(true);
      setDataLoading(true);
      pending = window.setTimeout(async () => {
        try {
          if (!(await loadRemoteData(userId, isCurrent)) && isCurrent()) {
            loadingOrLoadedId = undefined;
          }
        } catch {
          if (isCurrent()) {
            loadingOrLoadedId = undefined;
            setSyncError('Could not load your shared cards. Try signing in again.');
          }
        } finally {
          if (isCurrent()) {
            setAuthLoading(false);
            setDataLoading(false);
          }
        }
      }, 0);
    });

    return () => {
      active = false;
      sessionLoads.invalidate();
      window.clearTimeout(pending);
      listener.subscription.unsubscribe();
    };
  }, [loadRemoteData, sessionLoads]);

  // Refresh shared cards on return or reconnect and renew expiring photo URLs.
  useEffect(() => {
    if (!supabase || !currentUserId) return;
    let debounceTimer: number | undefined;
    let active = true;

    const scheduleReload = () => {
      if (!active) return;
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        const uidVal = authUserIdRef.current;
        if (!active || !uidVal) return;
        const isCurrent = sessionLoads.capture();
        void loadRemoteData(uidVal, isCurrent).catch(() => {
          if (active && isCurrent()) setSyncError('Could not refresh your shared cards. Try again.');
        });
      }, 450);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastRemoteLoadAtRef.current > 30_000) {
        scheduleReload();
      }
    };

    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        scheduleReload();
      }
    }, 45 * 60 * 1000);

    window.addEventListener('online', scheduleReload);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      window.clearTimeout(debounceTimer);
      window.clearInterval(refreshInterval);
      window.removeEventListener('online', scheduleReload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentUserId, loadRemoteData, sessionLoads]);

  // Persist local mock data ONLY in local dev mode
  useEffect(() => {
    if (!isLocalDemoMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }, [data]);

  useEffect(() => {
    if (!isLocalDemoMode) return;
    try {
      if (currentUserId) {
        localStorage.setItem(SESSION_KEY, currentUserId);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, [currentUserId]);

  const writeRemoteResult = async <T,>(
    request: PromiseLike<{ error: unknown; data: T }>,
    requireRow = false
  ): Promise<{ error: unknown; data: T } | null> => {
    const isCurrent = sessionLoads.capture();
    setSyncError(null);
    try {
      const result = await request;
      if (!isCurrent()) return null;
      if (!result.error && (!requireRow || result.data !== null)) {
        remoteSnapshots.invalidate();
        return result;
      }
      const errObj = result.error as { code?: string; message?: string } | null;
      if (errObj?.code === '42P01' || errObj?.code === 'PGRST205') {
        setSyncError(
          'Database schema needs the latest Supabase migration applied before saving this change.'
        );
        return null;
      }
    } catch {
      // Network failures can reject outright depending on the client.
    }
    if (isCurrent()) setSyncError('That change could not be saved. Check your connection and try again.');
    return null;
  };

  const writeRemote = async (
    request: PromiseLike<{ error: unknown; data: unknown }>,
    requireRow = false
  ) => (await writeRemoteResult(request, requireRow)) !== null;

  const saveRemoteCard = async (
    type: EntityTagType,
    id: string,
    fields: Record<string, unknown>,
    tags: string[] | undefined,
    create = false
  ) => {
    if (!supabase) return isLocalDemoMode;
    const ok = await writeRemote(
      supabase.rpc('save_card', {
        card_type: type,
        card_id: id,
        card_fields: fields,
        card_tags: tags ?? null,
        create_card: create,
      })
    );
    return ok;
  };

  const saveRemoteSubject = async (
    id: string,
    fields: Record<string, unknown>,
    tags: string[] | undefined,
    locations: PlaceLocation[] | undefined,
    create = false
  ) => {
    if (!supabase || locations === undefined) {
      return saveRemoteCard('subject', id, fields, tags, create);
    }

    const ok = await writeRemote(
      supabase.rpc('save_subject_with_locations', {
        p_subject_id: id,
        p_fields: fields,
        p_tags: tags ?? null,
        p_locations: locations.map((loc) =>
          hasCoordinates(loc)
            ? {
                id: loc.id,
                label: loc.label,
                address: loc.address,
                lat: loc.lat,
                lng: loc.lng,
                geocode_source: loc.geocodeSource ?? null,
                geocoded_address: loc.geocodedAddress ?? loc.address,
              }
            : { id: loc.id, label: loc.label, address: loc.address }
        ),
        p_create: create,
      })
    );
    return ok;
  };

  const deleteRemote = async (table: string, id: string) => {
    if (!supabase) return isLocalDemoMode;
    const ok = await writeRemote(
      supabase.from(table).delete().eq('id', id).select('id').maybeSingle(),
      true
    );
    return ok;
  };

  const actor = (): MemberId => currentUserId ?? 'kari';

  const login: StoreContextValue['login'] = async (email, password) => {
    const normalized = email.trim().toLowerCase();

    if (supabase) {
      const { data: authData, error } = await supabase.auth.signInWithPassword({
        email: normalized,
        password,
      });
      if (error || !authData.user) {
        return { ok: false, error: error?.message ?? 'Invalid email or password.' };
      }
      return { ok: true };
    }

    if (!isLocalDemoMode) {
      return {
        ok: false,
        error:
          'Supabase is not configured for this deployment. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
      };
    }

    if (normalized === 'kari@kariemi.app') {
      setCurrentUserId('kari');
      return { ok: true };
    }
    if (normalized === 'emi@kariemi.app') {
      setCurrentUserId('emi');
      return { ok: true };
    }
    return { ok: false, error: 'This is a private space for Kari and Emi only.' };
  };

  const quickLogin = (memberId: MemberId) => {
    if (!isLocalDemoMode) return;
    setCurrentUserId(memberId);
  };

  const logout = async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        setSyncError('Could not sign out. Try again.');
        return;
      }
    }
    setCurrentUserId(null);
  };

  const profiles = useMemo<Record<MemberId, MemberProfile>>(
    () => ({
      kari: { ...MEMBERS.kari, ...(data.profiles?.kari ?? {}) },
      emi: { ...MEMBERS.emi, ...(data.profiles?.emi ?? {}) },
    }),
    [data.profiles]
  );

  const switchMember = (memberId: MemberId) => {
    if (!isLocalDemoMode) return;
    setCurrentUserId(memberId);
  };

  const updateProfile: StoreContextValue['updateProfile'] = async (memberId, patch) => {
    if (memberId !== currentUserId) return { ok: false };

    const isCurrent = sessionLoads.capture();
    let avatar: { storagePath: string; url: string } | null | undefined;
    if (patch.avatarFile) {
      const upload = await uploadProfileAvatarFile(memberId, patch.avatarFile);
      if ('error' in upload) return { ok: false, error: upload.error };
      avatar = upload;
    } else if (patch.avatarFile === null) {
      avatar = null;
    }
    if (!isCurrent()) return { ok: false };

    const dbPatch: Record<string, unknown> = {
      name: patch.name,
    };
    if (patch.shortBio !== undefined) dbPatch.short_bio = patch.shortBio;
    if (patch.birthday !== undefined) dbPatch.birthday = patch.birthday || null;
    if (patch.phoneNumber !== undefined) dbPatch.phone_number = patch.phoneNumber || null;
    if (avatar !== undefined) dbPatch.avatar_url = avatar?.storagePath ?? null;
    if (patch.accentColor !== undefined) dbPatch.accent_color = patch.accentColor;
    if (patch.bannerColor !== undefined) dbPatch.banner_style = patch.bannerColor;

    if (
      supabase &&
      !(await writeRemote(
        supabase
          .from('members')
          .update(dbPatch)
          .eq('id', memberId)
          .select('id')
          .maybeSingle(),
        true
      ))
    ) {
      if (avatar && isCurrent()) void discardProfileAvatarFile(avatar.storagePath);
      return { ok: false };
    }
    if (supabase && avatar !== undefined) void cleanupPendingPhotoDeletions();
    setData((prev) => {
      const currentProfiles = {
        kari: { ...MEMBERS.kari, ...(prev.profiles?.kari ?? {}) },
        emi: { ...MEMBERS.emi, ...(prev.profiles?.emi ?? {}) },
      };
      const prevProfile = currentProfiles[memberId];
      return {
        ...prev,
        profiles: {
          ...currentProfiles,
          [memberId]: {
            ...prevProfile,
            name: patch.name,
            ...(patch.shortBio !== undefined ? { shortBio: patch.shortBio } : {}),
            ...(patch.birthday !== undefined ? { birthday: patch.birthday || undefined } : {}),
            ...(patch.phoneNumber !== undefined ? { phoneNumber: patch.phoneNumber || undefined } : {}),
            ...(avatar !== undefined ? { avatarUrl: avatar?.url, avatarPath: avatar?.storagePath } : {}),
            ...(patch.accentColor !== undefined ? { accentColor: patch.accentColor } : {}),
            ...(patch.bannerColor !== undefined ? { bannerColor: patch.bannerColor } : {}),
          },
        },
      };
    });
    return { ok: true };
  };

  const requestPasswordReset: StoreContextValue['requestPasswordReset'] = async (email) => {
    const normalized = email.trim().toLowerCase();
    if (supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(normalized, {
        redirectTo: new URL(PASSWORD_RESET_PATH, window.location.origin).href,
      });
      if (error) {
        return { ok: false, message: error.message };
      }
      return {
        ok: true,
        message: 'If this email belongs to Kari or Emi, a password recovery link has been sent.',
      };
    }

    if (!isLocalDemoMode) {
      return { ok: false, message: 'Supabase Auth is not configured.' };
    }
    if (normalized !== 'kari@kariemi.app' && normalized !== 'emi@kariemi.app') {
      return { ok: false, message: 'Only Kari and Emi accounts can request password recovery.' };
    }
    return {
      ok: true,
      message: `Local dev mode: simulated recovery link for ${normalized}.`,
    };
  };

  const changeRecoveredPassword = async (password: string): Promise<string | null> => {
    if (!supabase || !currentUserId || !recoveringPassword) {
      return 'This link is no longer valid. Request a new one from sign in.';
    }
    const { error } = await supabase.auth.updateUser({ password });
    return error?.message ?? null;
  };

  const refreshData = useCallback(async () => {
    if (dataLoading) return;
    const isCurrent = sessionLoads.capture();
    setDataLoading(true);
    try {
      if (supabase) {
        const { data: sessionRes } = await supabase.auth.getSession();
        const userId = sessionRes.session?.user.id;
        if (userId && isCurrent()) await loadRemoteData(userId, isCurrent);
      } else if (isLocalDemoMode) {
        await new Promise((resolve) => window.setTimeout(resolve, 260));
        setData(loadLocalMockData());
      }
    } catch {
      if (isCurrent()) setSyncError('Could not refresh your shared cards. Try again.');
    } finally {
      if (isCurrent()) setDataLoading(false);
    }
  }, [dataLoading, loadRemoteData, sessionLoads]);

  const resetDemoData = () => {
    if (!isLocalDemoMode) return;
    setData(INITIAL_MOCK_DATA);
  };

  // --- Events ---
  const createEvent: StoreContextValue['createEvent'] = async (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const resolvedDate =
      input.status === 'done' ? input.date || getTodayLocalDate() : input.date || undefined;
    const next: EventRecord = {
      ...input,
      date: resolvedDate,
      id: uid('evt'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    if (
      !(await saveRemoteCard(
        'event',
        next.id,
        {
          title: next.title,
          status: next.status,
          date: next.date ?? null,
          starts_at: next.startsAt ?? null,
          place_id: next.placeId ?? null,
          subject_id: next.subjectId ?? null,
          subject_name: next.subjectName ?? null,
          notes: next.notes ?? null,
        },
        next.tagIds,
        true
      ))
    ) {
      return null;
    }
    setData((prev) => ({ ...prev, events: [next, ...prev.events] }));
    return next;
  };

  const saveOuting: StoreContextValue['saveOuting'] = async ({ eventId, event, subjectId, subject, reviews, extraItems = [] }) => {
    const primary = { subjectId: subjectId ?? event?.subjectId ?? subject?.id, subject, reviews };
    const items = event || primary.subjectId || reviews.length ? [primary, ...extraItems] : extraItems;
    const itemIds = items.flatMap(item => item.subjectId ?? item.subject?.id ?? []);
    const who = currentUserId;
    if (!who) return 'rejected';
    if (supabase) {
      const isCurrent = sessionLoads.capture();
      try {
        const result = await supabase.rpc('save_outing_items', {
          outing_id: eventId,
          outing_fields: event ? {
            title: event.title,
            status: 'done',
            date: event.date,
            starts_at: event.startsAt ?? null,
            place_id: event.placeId ?? null,
            subject_id: event.subjectId ?? null,
            subject_name: event.subjectName ?? null,
            notes: event.notes ?? null,
          } : null,
          outing_tags: event?.tagIds ?? null,
          outing_items: items.map(({ subjectId, subject, reviews }) => ({
            subject_id: subjectId ?? subject?.id ?? null,
            subject: subject ? {
              id: subject.id,
              name: subject.name,
              kind: subject.kind,
              parent_place_id: subject.parentPlaceId ?? null,
              tmdb_id: subject.tmdbId ?? null,
              tmdb_media_type: subject.tmdbMediaType ?? null,
              release_year: subject.releaseYear ?? null,
              poster_path: subject.posterPath ?? null,
            } : null,
            reviews: reviews.map((review) => ({
              id: review.id,
              author_id: review.authorId,
              subject_id: review.subjectId ?? null,
              subject_name: review.subjectName,
              rating: review.rating ?? null,
              text: review.text ?? null,
              date: review.date,
              tag_ids: review.tagIds,
            })),
          })),
        });
        if (!isCurrent()) return 'unknown';
        if (result.error) {
          // A disconnected client can lose the response after the transaction commits.
          const rejected = result.status >= 400 && result.status < 500 && result.status !== 408;
          return rejected ? 'rejected' : 'unknown';
        }
        remoteSnapshots.invalidate();
      } catch {
        return 'unknown';
      }
    } else if (!isLocalDemoMode) {
      return 'rejected';
    }

    const now = new Date().toISOString();
    const audit = { createdBy: who, updatedBy: who, createdAt: now, updatedAt: now };
    setData((prev) => {
      const nextEvents = event && !prev.events.some((entry) => entry.id === eventId)
        ? [{ ...audit, ...event, id: eventId, itemIds: itemIds.filter(id => id !== event.subjectId), status: 'done' as const }, ...prev.events]
        : prev.events.map(entry => entry.id === eventId
          ? { ...entry, itemIds: [...new Set([...(entry.itemIds ?? []), ...itemIds])].filter(id => id !== entry.subjectId) }
          : entry);
      const newReviews = items.flatMap(item => item.reviews)
        .filter((review) => !prev.reviews.some((entry) => entry.id === review.id))
        .map((review) => ({ ...audit, ...review }));
      const nextSubjects = prev.subjects.map((entry) =>
        itemIds.includes(entry.id) && entry.tryStatus === 'want_to_try'
          ? { ...entry, tryStatus: 'tried' as const, updatedBy: who, updatedAt: now }
          : entry
      );
      for (const { subject } of items) {
        if (!subject || nextSubjects.some(entry => entry.id === subject.id)) continue;
        nextSubjects.unshift({ ...audit, ...subject, tryStatus: 'tried', tagIds: [] });
      }
      return { ...prev, events: nextEvents, reviews: [...newReviews, ...prev.reviews], subjects: nextSubjects };
    });
    return 'saved';
  };

  const updateEvent: StoreContextValue['updateEvent'] = async (id, patch, removeItems = []) => {
    const now = new Date().toISOString();
    const who = actor();
    const dbPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if ('date' in patch) dbPatch.date = patch.date ?? null;
    if ('startsAt' in patch) dbPatch.starts_at = patch.startsAt ?? null;
    if ('placeId' in patch) dbPatch.place_id = patch.placeId ?? null;
    if ('subjectId' in patch) dbPatch.subject_id = patch.subjectId ?? null;
    if ('subjectName' in patch) dbPatch.subject_name = patch.subjectName ?? null;
    if ('notes' in patch) dbPatch.notes = patch.notes ?? null;
    if (supabase) {
      if (!(await writeRemote(supabase.rpc('update_outing', {
        outing_id: id, outing_fields: dbPatch, outing_tags: patch.tagIds ?? null, remove_items: removeItems,
      })))) return false;
    } else if (!isLocalDemoMode) return false;
    setData((prev) => ({
      ...prev,
      events: prev.events.map((e) => {
        if (e.id !== id) return e;
        const next = { ...e, ...patch, updatedBy: who, updatedAt: now };
        next.itemIds = e.itemIds?.filter(item => item !== next.subjectId && !removeItems.includes(item));
        return next;
      }),
    }));
    return true;
  };

  const toggleEventStatus: StoreContextValue['toggleEventStatus'] = async (id) => {
    const existing = data.events.find((e) => e.id === id);
    if (!existing) return false;
    const nextStatus = existing.status === 'pending' ? 'done' : 'pending';
    const nextPatch: Partial<EventRecord> = { status: nextStatus };
    if (nextStatus === 'done' && !existing.date) {
      nextPatch.date = getTodayLocalDate();
    }
    return updateEvent(id, nextPatch);
  };

  const deleteEvent: StoreContextValue['deleteEvent'] = async (id) => {
    if (!(await deleteRemote('events', id))) return false;
    void cleanupPendingPhotoDeletions();
    setData((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
      reviews: prev.reviews.map((r) => (r.eventId === id ? { ...r, eventId: undefined } : r)),
    }));
    return true;
  };

  // --- Subjects ---
  const createSubject: StoreContextValue['createSubject'] = async (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const normalizedLocations =
      input.kind === 'place'
        ? carryCoordinates(normalizePlaceLocations(input.locations, input.location), undefined)
        : [];
    const next: SubjectRecord = {
      ...input,
      tryStatus: input.tryStatus ?? 'tried',
      location: input.kind === 'place' ? (normalizedLocations[0]?.address ?? undefined) : undefined,
      locations: input.kind === 'place' ? normalizedLocations : undefined,
      id: uid('sub'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    if (
      !(await saveRemoteSubject(
        next.id,
        {
          name: next.name,
          kind: next.kind,
          try_status: next.tryStatus ?? 'tried',
          parent_place_id: next.parentPlaceId ?? null,
          location: next.location ?? null,
          tmdb_id: next.tmdbId ?? null,
          tmdb_media_type: next.tmdbMediaType ?? null,
          release_year: next.releaseYear ?? null,
          poster_path: next.posterPath ?? null,
          notes: next.notes ?? null,
          date: next.date ?? null,
        },
        next.tagIds,
        normalizedLocations.length > 0 ? normalizedLocations : undefined,
        true
      ))
    ) {
      return null;
    }
    setData((prev) => ({ ...prev, subjects: [next, ...prev.subjects] }));
    if (next.kind === 'place') void locatePlaceLocations(next.id, normalizedLocations);
    return next;
  };

  const updateSubject: StoreContextValue['updateSubject'] = async (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    const normalizedPatch: Partial<Omit<SubjectRecord, 'id' | 'createdBy' | 'createdAt'>> = {
      ...patch,
    };
    let syncedLocations: PlaceLocation[] | undefined;
    if (patch.locations !== undefined || 'location' in patch) {
      if (!placeLocationsLoaded) {
        setSyncError('Could not load saved locations. Refresh before changing them.');
        return false;
      }
      syncedLocations = carryCoordinates(
        normalizePlaceLocations(patch.locations, patch.location),
        data.subjects.find((s) => s.id === id)?.locations
      );
      normalizedPatch.locations = syncedLocations;
      normalizedPatch.location = syncedLocations[0]?.address ?? undefined;
    }

    const dbPatch: Record<string, unknown> = {};
    if (normalizedPatch.name !== undefined) dbPatch.name = normalizedPatch.name;
    if (normalizedPatch.kind !== undefined) dbPatch.kind = normalizedPatch.kind;
    if (normalizedPatch.tryStatus !== undefined) dbPatch.try_status = normalizedPatch.tryStatus;
    if ('parentPlaceId' in normalizedPatch)
      dbPatch.parent_place_id = normalizedPatch.parentPlaceId ?? null;
    if ('location' in normalizedPatch) dbPatch.location = normalizedPatch.location ?? null;
    if ('tmdbId' in normalizedPatch) dbPatch.tmdb_id = normalizedPatch.tmdbId ?? null;
    if ('tmdbMediaType' in normalizedPatch)
      dbPatch.tmdb_media_type = normalizedPatch.tmdbMediaType ?? null;
    if ('releaseYear' in normalizedPatch)
      dbPatch.release_year = normalizedPatch.releaseYear ?? null;
    if ('posterPath' in normalizedPatch) dbPatch.poster_path = normalizedPatch.posterPath ?? null;
    if ('notes' in normalizedPatch) dbPatch.notes = normalizedPatch.notes ?? null;
    if ('date' in normalizedPatch) dbPatch.date = normalizedPatch.date ?? null;
    if (!(await saveRemoteSubject(id, dbPatch, normalizedPatch.tagIds, syncedLocations))) return false;
    setData((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === id ? { ...s, ...normalizedPatch, updatedBy: who, updatedAt: now } : s
      ),
    }));
    if (syncedLocations) void locatePlaceLocations(id, syncedLocations);
    return true;
  };

  // --- Map pins ---
  /** Writes one location's pin (or clears it) without touching the rest of the place. */
  const setLocationPin = async (
    subjectId: string,
    locationId: string,
    address: string,
    pin: { lat: number; lng: number; source: GeocodeSource } | null
  ): Promise<boolean> => {
    if (supabase) {
      const ok = await writeRemote(
        supabase.rpc('set_place_location_coordinates', {
          p_location_id: locationId,
          p_lat: pin?.lat ?? null,
          p_lng: pin?.lng ?? null,
          p_source: pin?.source ?? null,
          p_geocoded_address: pin ? address : null,
        })
      );
      if (!ok) return false;
    } else if (!isLocalDemoMode) {
      return false;
    }
    setData((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id !== subjectId || !s.locations
          ? s
          : {
              ...s,
              locations: s.locations.map((loc) =>
                loc.id !== locationId || loc.address !== address
                  ? loc
                  : pin
                    ? { ...loc, lat: pin.lat, lng: pin.lng, geocodeSource: pin.source, geocodedAddress: address }
                    : { ...loc, lat: undefined, lng: undefined, geocodeSource: undefined, geocodedAddress: undefined }
              ),
            }
      ),
    }));
    return true;
  };

  /**
   * Looks up coordinates for saved locations that don't have any yet, one at a time
   * (Nominatim allows 1 request/second). Never blocks saving; failures just leave no pin.
   */
  const locatePlaceLocations = async (
    subjectId: string,
    locations: PlaceLocation[]
  ): Promise<{ located: number; notFound: number; unavailable: number }> => {
    const summary = { located: 0, notFound: 0, unavailable: 0 };
    if (!supabase && !isLocalDemoMode) return summary;
    for (const loc of locationsNeedingGeocode(locations)) {
      const outcome = await geocodeSequentially(loc.address);
      if ('lat' in outcome) {
        const ok = await setLocationPin(subjectId, loc.id, loc.address, outcome);
        if (ok) summary.located += 1;
        else summary.unavailable += 1;
      } else if ('notFound' in outcome) {
        summary.notFound += 1;
      } else {
        summary.unavailable += 1;
      }
    }
    return summary;
  };

  const locateMissingPins: StoreContextValue['locateMissingPins'] = async () => {
    const total = { located: 0, notFound: 0, unavailable: 0 };
    for (const subject of data.subjects) {
      if (subject.kind !== 'place' || !subject.locations?.length) continue;
      const result = await locatePlaceLocations(subject.id, subject.locations);
      total.located += result.located;
      total.notFound += result.notFound;
      total.unavailable += result.unavailable;
    }
    return total;
  };

  const deleteSubject: StoreContextValue['deleteSubject'] = async (id) => {
    if (!(await deleteRemote('subjects', id))) return false;
    void cleanupPendingPhotoDeletions();
    setData((prev) => ({
      ...prev,
      subjects: prev.subjects
        .filter((s) => s.id !== id)
        .map((s) => (s.parentPlaceId === id ? { ...s, parentPlaceId: undefined } : s)),
      events: prev.events.map((event) =>
        event.placeId === id || event.subjectId === id || event.itemIds?.includes(id)
          ? {
              ...event,
              itemIds: event.itemIds?.filter(item => item !== id),
              placeId: event.placeId === id ? undefined : event.placeId,
              subjectId: event.subjectId === id ? undefined : event.subjectId,
            }
          : event
      ),
      reviews: prev.reviews.map((r) => (r.subjectId === id ? { ...r, subjectId: undefined } : r)),
      preferences: prev.preferences.map((p) =>
        p.subjectId === id ? { ...p, subjectId: undefined } : p
      ),
    }));
    return true;
  };

  const mergeSubjects: StoreContextValue['mergeSubjects'] = async (keepId, dropId) => {
    if (!keepId || !dropId || keepId === dropId) return false;
    const keep = data.subjects.find((subject) => subject.id === keepId);
    const drop = data.subjects.find((subject) => subject.id === dropId);
    if (!keep || !drop || !canMergeSubjects(keep, drop)) return false;
    if (supabase) {
      const ok = await writeRemote(
        supabase.rpc('merge_duplicate_subjects', {
          p_keep_id: keepId,
          p_drop_id: dropId,
        })
      );
      if (!ok) return false;
    } else if (!isLocalDemoMode) {
      return false;
    }
    const now = new Date().toISOString();
    const who = actor();
    setData((prev) => applyLocalSubjectMerge(prev, keepId, dropId, who, now));
    return true;
  };

  // --- Photos (Events & Subjects, max 3 per entity) ---
  const addEntityPhoto: StoreContextValue['addEntityPhoto'] = async (
    entityType,
    entityId,
    file,
    caption
  ) => {
    const existingPhotos =
      entityType === 'event'
        ? data.events.find((e) => e.id === entityId)?.photos ?? []
        : data.subjects.find((s) => s.id === entityId)?.photos ?? [];

    if (existingPhotos.length >= MAX_ENTITY_PHOTOS) {
      return { ok: false, error: `You can attach up to ${MAX_ENTITY_PHOTOS} photos per card.` };
    }

    const validationError = validatePhotoFile(file);
    if (validationError) return { ok: false, error: validationError };

    const isCurrent = sessionLoads.capture();
    const photoId = uid('pho');
    const storagePath = getEntityPhotoPath(entityType, entityId, photoId, file);
    const who = actor();
    const now = new Date().toISOString();
    let sortOrder = existingPhotos.reduce((max, p) => Math.max(max, p.sortOrder), -1) + 1;
    const cleanCaption = caption?.trim() || undefined;

    if (supabase) {
      const metadata = await writeRemoteResult(
        supabase.from('entity_photos').insert({
          id: photoId,
          entity_type: entityType,
          entity_id: entityId,
          storage_path: storagePath,
          caption: cleanCaption ?? null,
          sort_order: sortOrder,
          created_by: who,
        }).select('sort_order').single(),
        true
      );
      if (!metadata?.data) {
        return { ok: false, error: 'Could not save photo metadata.' };
      }
      sortOrder = metadata.data.sort_order;
    }

    let uploaded: Awaited<ReturnType<typeof uploadEntityPhotoFile>>;
    try {
      uploaded = await uploadEntityPhotoFile(storagePath, file);
    } catch {
      uploaded = { error: 'Could not upload photo. Check your connection and try again.' };
    }
    if (!isCurrent()) return { ok: false };
    if ('error' in uploaded) {
      if (supabase && await deleteRemote('entity_photos', photoId)) {
        void cleanupPendingPhotoDeletions();
      }
      return { ok: false, error: uploaded.error };
    }
    if (supabase) remoteSnapshots.invalidate();

    const photo: PhotoRecord = {
      id: photoId,
      entityType,
      entityId,
      storagePath,
      url: uploaded.url,
      caption: cleanCaption,
      sortOrder,
      createdBy: who,
      createdAt: now,
    };

    setData((prev) =>
      entityType === 'event'
        ? {
            ...prev,
            events: prev.events.map((e) =>
              e.id === entityId ? { ...e, photos: [...(e.photos ?? []), photo] } : e
            ),
          }
        : {
            ...prev,
            subjects: prev.subjects.map((s) =>
              s.id === entityId ? { ...s, photos: [...(s.photos ?? []), photo] } : s
            ),
          }
    );

    return { ok: true, photo };
  };

  const deleteEntityPhoto: StoreContextValue['deleteEntityPhoto'] = async (
    entityType,
    entityId,
    photoId
  ) => {
    const existingList =
      entityType === 'event'
        ? data.events.find((e) => e.id === entityId)?.photos ?? []
        : data.subjects.find((s) => s.id === entityId)?.photos ?? [];
    const target = existingList.find((p) => p.id === photoId);
    if (!target) return false;

    if (supabase && !(await deleteRemote('entity_photos', photoId))) {
      return false;
    }

    setData((prev) =>
      entityType === 'event'
        ? {
            ...prev,
            events: prev.events.map((e) =>
              e.id === entityId
                ? { ...e, photos: (e.photos ?? []).filter((p) => p.id !== photoId) }
                : e
            ),
          }
        : {
            ...prev,
            subjects: prev.subjects.map((s) =>
              s.id === entityId
                ? { ...s, photos: (s.photos ?? []).filter((p) => p.id !== photoId) }
                : s
            ),
          }
    );

    void cleanupPendingPhotoDeletions();
    return true;
  };

  // --- Reviews ---
  const createReview: StoreContextValue['createReview'] = async (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const next: ReviewRecord = {
      ...input,
      id: uid('rev'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    if (
      !(await saveRemoteCard(
        'review',
        next.id,
        {
          author_id: next.authorId,
          subject_name: next.subjectName,
          subject_id: next.subjectId ?? null,
          event_id: next.eventId ?? null,
          rating: next.rating ?? null,
          text: next.text ?? null,
          date: next.date,
        },
        next.tagIds,
        true
      ))
    ) {
      return null;
    }
    const shouldPromoteSubject = Boolean(
      next.subjectId &&
        data.subjects.some((s) => s.id === next.subjectId && s.tryStatus === 'want_to_try')
    );
    if (shouldPromoteSubject && next.subjectId) {
      await saveRemoteSubject(next.subjectId, { try_status: 'tried' }, undefined, undefined);
    }
    setData((prev) => ({
      ...prev,
      reviews: [next, ...prev.reviews],
      subjects: shouldPromoteSubject
        ? prev.subjects.map((s) =>
            s.id === next.subjectId && s.tryStatus === 'want_to_try'
              ? { ...s, tryStatus: 'tried', updatedBy: who, updatedAt: now }
              : s
          )
        : prev.subjects,
    }));
    return next;
  };

  const updateReview: StoreContextValue['updateReview'] = async (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    const dbPatch: Record<string, unknown> = {};
    if (patch.authorId !== undefined) dbPatch.author_id = patch.authorId;
    if (patch.subjectName !== undefined) dbPatch.subject_name = patch.subjectName;
    if ('subjectId' in patch) dbPatch.subject_id = patch.subjectId ?? null;
    if ('eventId' in patch) dbPatch.event_id = patch.eventId ?? null;
    if ('rating' in patch) dbPatch.rating = patch.rating ?? null;
    if ('text' in patch) dbPatch.text = patch.text ?? null;
    if (patch.date !== undefined) dbPatch.date = patch.date;
    if (!(await saveRemoteCard('review', id, dbPatch, patch.tagIds))) return false;
    setData((prev) => ({
      ...prev,
      reviews: prev.reviews.map((r) =>
        r.id === id ? { ...r, ...patch, updatedBy: who, updatedAt: now } : r
      ),
    }));
    return true;
  };

  const deleteReview: StoreContextValue['deleteReview'] = async (id) => {
    if (!(await deleteRemote('reviews', id))) return false;
    setData((prev) => ({ ...prev, reviews: prev.reviews.filter((r) => r.id !== id) }));
    return true;
  };

  // --- Preferences ---
  const createPreference: StoreContextValue['createPreference'] = async (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const next: PreferenceRecord = {
      ...input,
      category: input.category ?? 'other',
      id: uid('pref'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    if (
      !(await saveRemoteCard(
        'preference',
        next.id,
        {
          person_id: next.personId,
          title: next.title,
          category: next.category ?? 'other',
          subject_id: next.subjectId ?? null,
          subject_name: next.subjectName ?? null,
          note: next.note,
          date: next.date ?? null,
        },
        next.tagIds,
        true
      ))
    ) {
      return null;
    }
    setData((prev) => ({ ...prev, preferences: [next, ...prev.preferences] }));
    return next;
  };

  const updatePreference: StoreContextValue['updatePreference'] = async (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    const dbPatch: Record<string, unknown> = {};
    if (patch.personId !== undefined) dbPatch.person_id = patch.personId;
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.category !== undefined) dbPatch.category = patch.category;
    if ('subjectId' in patch) dbPatch.subject_id = patch.subjectId ?? null;
    if ('subjectName' in patch) dbPatch.subject_name = patch.subjectName ?? null;
    if (patch.note !== undefined) dbPatch.note = patch.note;
    if ('date' in patch) dbPatch.date = patch.date ?? null;
    if (!(await saveRemoteCard('preference', id, dbPatch, patch.tagIds))) return false;
    setData((prev) => ({
      ...prev,
      preferences: prev.preferences.map((p) =>
        p.id === id ? { ...p, ...patch, updatedBy: who, updatedAt: now } : p
      ),
    }));
    return true;
  };

  const deletePreference: StoreContextValue['deletePreference'] = async (id) => {
    if (!(await deleteRemote('preferences', id))) return false;
    setData((prev) => ({ ...prev, preferences: prev.preferences.filter((p) => p.id !== id) }));
    return true;
  };

  // --- Wishlist ---
  const createWishlist: StoreContextValue['createWishlist'] = async (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const next: WishlistRecord = {
      ...input,
      reservedBy: input.status === 'reserved' ? (input.reservedBy ?? who) : undefined,
      id: uid('wish'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    if (
      !(await saveRemoteCard(
        'wishlist',
        next.id,
        {
          title: next.title,
          recipient_id: next.recipientId,
          status: next.status,
          reserved_by: next.reservedBy ?? null,
          occasion: next.occasion ?? null,
          url: next.url ?? null,
          notes: next.notes ?? null,
          date: next.date ?? null,
        },
        next.tagIds,
        true
      ))
    ) {
      return null;
    }
    setData((prev) => ({ ...prev, wishlist: [next, ...prev.wishlist] }));
    return next;
  };

  const updateWishlist: StoreContextValue['updateWishlist'] = async (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    const dbPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.recipientId !== undefined) dbPatch.recipient_id = patch.recipientId;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if ('reservedBy' in patch) dbPatch.reserved_by = patch.reservedBy ?? null;
    if ('occasion' in patch) dbPatch.occasion = patch.occasion ?? null;
    if ('url' in patch) dbPatch.url = patch.url ?? null;
    if ('notes' in patch) dbPatch.notes = patch.notes ?? null;
    if ('date' in patch) dbPatch.date = patch.date ?? null;
    if (!(await saveRemoteCard('wishlist', id, dbPatch, patch.tagIds))) return false;
    setData((prev) => ({
      ...prev,
      wishlist: prev.wishlist.map((w) =>
        w.id === id ? { ...w, ...patch, updatedBy: who, updatedAt: now } : w
      ),
    }));
    return true;
  };

  const deleteWishlist: StoreContextValue['deleteWishlist'] = async (id) => {
    if (!(await deleteRemote('wishlist', id))) return false;
    setData((prev) => ({ ...prev, wishlist: prev.wishlist.filter((w) => w.id !== id) }));
    return true;
  };

  // --- Tags ---
  const createTag: StoreContextValue['createTag'] = async (rawName) => {
    const clean = rawName.trim().toLowerCase().replace(/^#+/, '');
    if (!clean) return null;
    const existing = data.tags.find((t) => t.name.toLowerCase() === clean);
    if (existing) return existing;
    const next: TagRecord = { id: uid('tag'), name: clean };
    if (supabase && !(await writeRemote(supabase.from('tags').insert(next)))) return null;
    setData((prev) => ({ ...prev, tags: [...prev.tags, next] }));
    return next;
  };

  const renameTag: StoreContextValue['renameTag'] = async (id, rawName) => {
    const clean = rawName.trim().toLowerCase().replace(/^#+/, '');
    if (!clean) return { ok: false };

    let savedId = id;
    if (supabase) {
      const isCurrent = sessionLoads.capture();
      const result = await writeRemoteResult(
        supabase.rpc('rename_or_merge_tag', {
          source_tag_id: id,
          new_name: clean,
        }),
        true
      );
      if (!isCurrent() || typeof result?.data !== 'string') return { ok: false };
      savedId = result.data;
    } else {
      savedId = data.tags.find((tag) => tag.id !== id && tag.name.toLowerCase() === clean)?.id ?? id;
    }

    setData((prev) => applyTagChange(prev, id, { id: savedId, name: clean }));
    return savedId === id ? { ok: true } : { ok: true, mergedInto: clean };
  };

  const deleteTag: StoreContextValue['deleteTag'] = async (id) => {
    if (!(await deleteRemote('tags', id))) return false;
    setData((prev) => ({
      ...prev,
      tags: prev.tags.filter((t) => t.id !== id),
      events: prev.events.map((e) => ({ ...e, tagIds: e.tagIds.filter((tid) => tid !== id) })),
      subjects: prev.subjects.map((s) => ({ ...s, tagIds: s.tagIds.filter((tid) => tid !== id) })),
      reviews: prev.reviews.map((r) => ({ ...r, tagIds: r.tagIds.filter((tid) => tid !== id) })),
      preferences: prev.preferences.map((p) => ({
        ...p,
        tagIds: p.tagIds.filter((tid) => tid !== id),
      })),
      wishlist: prev.wishlist.map((w) => ({
        ...w,
        tagIds: w.tagIds.filter((tid) => tid !== id),
      })),
    }));
    return true;
  };

  // --- Dynamic Types & Categories (Taxonomies) ---
  const taxonomies = useMemo<TaxonomyRecord[]>(
    () =>
      data.taxonomies && data.taxonomies.length > 0
        ? data.taxonomies
            .map((tax) =>
              tax.groupKey === 'subject_kind' && tax.slug === 'menu_item' && !tax.isSystem
                ? { ...tax, isSystem: true }
                : tax
            )
            .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
        : DEFAULT_TAXONOMIES,
    [data.taxonomies]
  );

  const subjectTypes = useMemo(
    () => taxonomies.filter((t) => t.groupKey === 'subject_kind'),
    [taxonomies]
  );

  const preferenceCategories = useMemo(
    () => taxonomies.filter((t) => t.groupKey === 'preference_category'),
    [taxonomies]
  );

  const getSubjectTypeLabel = useCallback(
    (slug: string): string => {
      const found = subjectTypes.find((t) => t.slug === slug);
      if (found) return found.label;
      if (SUBJECT_KIND_LABELS[slug]) return SUBJECT_KIND_LABELS[slug];
      return slug.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    },
    [subjectTypes]
  );

  const getPreferenceCategoryLabel = useCallback(
    (slug: string): string => {
      const found = preferenceCategories.find((t) => t.slug === slug);
      if (found) return found.label;
      if (PREFERENCE_CATEGORY_LABELS[slug]) return PREFERENCE_CATEGORY_LABELS[slug];
      return slug.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    },
    [preferenceCategories]
  );

  const getSubjectReviewBucket = useCallback(
    (slug?: string): ReviewBucket => {
      if (!slug) return 'other';
      const found = subjectTypes.find((t) => t.slug === slug);
      if (found?.reviewBucket) return found.reviewBucket;
      if (slug === 'menu_item') return 'food';
      if (slug === 'movie') return 'movies';
      if (slug === 'place') return 'places';
      return 'other';
    },
    [subjectTypes]
  );

  const createTaxonomy: StoreContextValue['createTaxonomy'] = async (
    groupKey,
    rawLabel,
    reviewBucket
  ) => {
    const cleanLabel = rawLabel.trim();
    if (!cleanLabel) return null;

    const existingGroup = taxonomies.filter((t) => t.groupKey === groupKey);
    const duplicate = existingGroup.find(
      (t) => t.label.trim().toLowerCase() === cleanLabel.toLowerCase()
    );
    if (duplicate) return duplicate;

    const baseSlug =
      cleanLabel
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || `custom_${Date.now().toString(36)}`;

    let slug = baseSlug;
    let suffix = 2;
    while (existingGroup.some((t) => t.slug === slug)) {
      slug = `${baseSlug}_${suffix}`;
      suffix += 1;
    }

    const maxOrder = existingGroup
      .filter((t) => t.slug !== 'other')
      .reduce((acc, t) => Math.max(acc, t.sortOrder), 0);
    const next: TaxonomyRecord = {
      id: uid('tax'),
      groupKey,
      slug,
      label: cleanLabel,
      reviewBucket: groupKey === 'subject_kind' ? (reviewBucket ?? 'other') : undefined,
      isSystem: false,
      sortOrder: maxOrder + 10,
    };

    if (supabase) {
      const ok = await writeRemote(
        supabase.from('app_taxonomies').insert({
          id: next.id,
          group_key: next.groupKey,
          slug: next.slug,
          label: next.label,
          review_bucket: next.reviewBucket ?? null,
          is_system: false,
          sort_order: next.sortOrder,
        })
      );
      if (!ok) return null;
    }

    setData((prev) => {
      const base = prev.taxonomies && prev.taxonomies.length > 0 ? prev.taxonomies : DEFAULT_TAXONOMIES;
      return { ...prev, taxonomies: [...base, next] };
    });
    return next;
  };

  const updateTaxonomy: StoreContextValue['updateTaxonomy'] = async (id, patch) => {
    const cleanLabel = patch.label.trim();
    if (!cleanLabel) return false;
    const existing = taxonomies.find((t) => t.id === id);
    if (!existing) return false;

    const nextBucket =
      existing.groupKey === 'subject_kind'
        ? (patch.reviewBucket ?? existing.reviewBucket ?? 'other')
        : undefined;

    if (supabase) {
      const ok = await writeRemote(
        supabase
          .from('app_taxonomies')
          .update({
            label: cleanLabel,
            review_bucket: nextBucket ?? null,
          })
          .eq('id', id)
          .select('id')
          .maybeSingle(),
        true
      );
      if (!ok) return false;
    }

    setData((prev) => {
      const base = prev.taxonomies && prev.taxonomies.length > 0 ? prev.taxonomies : DEFAULT_TAXONOMIES;
      return {
        ...prev,
        taxonomies: base.map((t) =>
          t.id === id ? { ...t, label: cleanLabel, reviewBucket: nextBucket } : t
        ),
      };
    });
    return true;
  };

  const deleteTaxonomy: StoreContextValue['deleteTaxonomy'] = async (id) => {
    const target = taxonomies.find((t) => t.id === id);
    if (!target || target.isSystem) return false;

    const audit = { updatedBy: actor(), updatedAt: new Date().toISOString() };
    if (supabase) {
      const ok = await writeRemote(
        supabase.rpc('delete_taxonomy_with_fallback', { taxonomy_id: id })
      );
      if (!ok) return false;
    }

    setData((prev) => {
      const base = prev.taxonomies && prev.taxonomies.length > 0 ? prev.taxonomies : DEFAULT_TAXONOMIES;
      return {
        ...prev,
        taxonomies: base.filter((t) => t.id !== id),
        subjects:
          target.groupKey === 'subject_kind'
            ? prev.subjects.map((s) => (s.kind === target.slug ? { ...s, ...audit, kind: 'other' } : s))
            : prev.subjects,
        preferences:
          target.groupKey === 'preference_category'
            ? prev.preferences.map((p) =>
                p.category === target.slug ? { ...p, ...audit, category: 'other' } : p
              )
            : prev.preferences,
      };
    });
    return true;
  };

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      data,
      profiles,
      currentUserId,
      authLoading,
      dataLoading,
      recoveringPassword,
      changeRecoveredPassword,
      isLocalDemo: isLocalDemoMode,
      isBackendConfigured: Boolean(supabase),
      syncError,
      placeLocationsLoaded,
      refreshData,
      login,
      quickLogin,
      logout,
      switchMember,
      updateProfile,
      requestPasswordReset,
      resetDemoData,
      createEvent,
      saveOuting,
      updateEvent,
      toggleEventStatus,
      deleteEvent,
      createSubject,
      updateSubject,
      deleteSubject,
      mergeSubjects,
      locateMissingPins,
      addEntityPhoto,
      deleteEntityPhoto,
      createReview,
      updateReview,
      deleteReview,
      createPreference,
      updatePreference,
      deletePreference,
      createWishlist,
      updateWishlist,
      deleteWishlist,
      createTag,
      renameTag,
      deleteTag,
      taxonomies,
      subjectTypes,
      preferenceCategories,
      getSubjectTypeLabel,
      getPreferenceCategoryLabel,
      getSubjectReviewBucket,
      createTaxonomy,
      updateTaxonomy,
      deleteTaxonomy,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      data,
      profiles,
      currentUserId,
      authLoading,
      dataLoading,
      recoveringPassword,
      syncError,
      placeLocationsLoaded,
      refreshData,
      taxonomies,
      subjectTypes,
      preferenceCategories,
      getSubjectTypeLabel,
      getPreferenceCategoryLabel,
      getSubjectReviewBucket,
    ]
  );

  return <StoreContext.Provider value={contextValue}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
