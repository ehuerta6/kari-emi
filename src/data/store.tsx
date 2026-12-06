import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  MEMBERS,
  type AppDataState,
  type EventRecord,
  type MemberId,
  type MemberProfile,
  type PreferenceRecord,
  type ReviewRecord,
  type SubjectRecord,
  type TagRecord,
  type WishlistRecord,
} from '../types/domain';
import { INITIAL_MOCK_DATA } from './mockData';

const STORAGE_KEY = 'kari_emi_mvp_data_en_v3';
const SESSION_KEY = 'kari_emi_mvp_session_v1';

const MOCK_CREDENTIALS: Record<string, { memberId: MemberId; password: string }> = {
  'kari@kariemi.app': { memberId: 'kari', password: 'kari123' },
  'emi@kariemi.app': { memberId: 'emi', password: 'emi123' },
};

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadInitialData(): AppDataState {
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

function loadInitialSession(): MemberId | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw === 'kari' || raw === 'emi') return raw;
  } catch {
    // ignore
  }
  return null;
}

export interface StoreContextValue {
  data: AppDataState;
  profiles: Record<MemberId, MemberProfile>;
  currentUserId: MemberId | null;
  login: (email: string, password: string) => { ok: boolean; error?: string };
  quickLogin: (memberId: MemberId) => void;
  logout: () => void;
  switchMember: (memberId: MemberId) => void;
  updateProfile: (memberId: MemberId, patch: { name: string; shortBio: string }) => void;
  requestPasswordReset: (email: string) => { ok: boolean; message: string };
  resetDemoData: () => void;

  // Events
  createEvent: (input: Omit<EventRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>) => EventRecord;
  updateEvent: (id: string, patch: Partial<Omit<EventRecord, 'id' | 'createdBy' | 'createdAt'>>) => void;
  toggleEventStatus: (id: string) => void;
  deleteEvent: (id: string) => void;

  // Subjects
  createSubject: (input: Omit<SubjectRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>) => SubjectRecord;
  updateSubject: (id: string, patch: Partial<Omit<SubjectRecord, 'id' | 'createdBy' | 'createdAt'>>) => void;
  deleteSubject: (id: string) => void;

  // Reviews
  createReview: (input: Omit<ReviewRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>) => ReviewRecord;
  updateReview: (id: string, patch: Partial<Omit<ReviewRecord, 'id' | 'createdBy' | 'createdAt'>>) => void;
  deleteReview: (id: string) => void;

  // Preferences
  createPreference: (input: Omit<PreferenceRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>) => PreferenceRecord;
  updatePreference: (id: string, patch: Partial<Omit<PreferenceRecord, 'id' | 'createdBy' | 'createdAt'>>) => void;
  deletePreference: (id: string) => void;

  // Wishlist
  createWishlist: (input: Omit<WishlistRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>) => WishlistRecord;
  updateWishlist: (id: string, patch: Partial<Omit<WishlistRecord, 'id' | 'createdBy' | 'createdAt'>>) => void;
  toggleWishlistStatus: (id: string) => void;
  deleteWishlist: (id: string) => void;

  // Tags
  createTag: (name: string) => TagRecord;
  renameTag: (id: string, name: string) => void;
  deleteTag: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppDataState>(loadInitialData);
  const [currentUserId, setCurrentUserId] = useState<MemberId | null>(loadInitialSession);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }, [data]);

  useEffect(() => {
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

  const actor = (): MemberId => currentUserId ?? 'kari';

  const login = (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    const record = MOCK_CREDENTIALS[normalized];
    if (!record) {
      return {
        ok: false,
        error: 'This is a private space for Kari and Emi only.',
      };
    }
    if (record.password !== password) {
      return {
        ok: false,
        error: 'Incorrect password. Use the quick demo buttons or request a password reset.',
      };
    }
    setCurrentUserId(record.memberId);
    return { ok: true };
  };

  const quickLogin = (memberId: MemberId) => {
    setCurrentUserId(memberId);
  };

  const logout = () => {
    setCurrentUserId(null);
  };

  const profiles: Record<MemberId, MemberProfile> = {
    kari: { ...MEMBERS.kari, ...(data.profiles?.kari ?? {}) },
    emi: { ...MEMBERS.emi, ...(data.profiles?.emi ?? {}) },
  };

  const switchMember = (memberId: MemberId) => {
    setCurrentUserId(memberId);
  };

  const updateProfile: StoreContextValue['updateProfile'] = (memberId, patch) => {
    setData((prev) => {
      const currentProfiles = {
        kari: { ...MEMBERS.kari, ...(prev.profiles?.kari ?? {}) },
        emi: { ...MEMBERS.emi, ...(prev.profiles?.emi ?? {}) },
      };
      return {
        ...prev,
        profiles: {
          ...currentProfiles,
          [memberId]: {
            ...currentProfiles[memberId],
            name: patch.name,
            shortBio: patch.shortBio,
          },
        },
      };
    });
  };

  const requestPasswordReset = (email: string) => {
    const normalized = email.trim().toLowerCase();
    if (!MOCK_CREDENTIALS[normalized]) {
      return {
        ok: false,
        message: 'Only Kari and Emi accounts can request password recovery.',
      };
    }
    return {
      ok: true,
      message: `Simulated recovery link sent to ${normalized}. In production this is handled by Supabase Auth.`,
    };
  };

  const resetDemoData = () => {
    setData(INITIAL_MOCK_DATA);
  };

  // --- Events ---
  const createEvent: StoreContextValue['createEvent'] = (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const next: EventRecord = {
      ...input,
      id: uid('evt'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => ({ ...prev, events: [next, ...prev.events] }));
    return next;
  };

  const updateEvent: StoreContextValue['updateEvent'] = (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    setData((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === id ? { ...e, ...patch, updatedBy: who, updatedAt: now } : e
      ),
    }));
  };

  const toggleEventStatus: StoreContextValue['toggleEventStatus'] = (id) => {
    const now = new Date().toISOString();
    const who = actor();
    setData((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === id
          ? {
              ...e,
              status: e.status === 'pending' ? 'done' : 'pending',
              updatedBy: who,
              updatedAt: now,
            }
          : e
      ),
    }));
  };

  const deleteEvent: StoreContextValue['deleteEvent'] = (id) => {
    setData((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
      reviews: prev.reviews.map((r) =>
        r.eventId === id ? { ...r, eventId: undefined } : r
      ),
    }));
  };

  // --- Subjects ---
  const createSubject: StoreContextValue['createSubject'] = (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const next: SubjectRecord = {
      ...input,
      id: uid('sub'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => ({ ...prev, subjects: [next, ...prev.subjects] }));
    return next;
  };

  const updateSubject: StoreContextValue['updateSubject'] = (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    setData((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === id ? { ...s, ...patch, updatedBy: who, updatedAt: now } : s
      ),
    }));
  };

  const deleteSubject: StoreContextValue['deleteSubject'] = (id) => {
    setData((prev) => ({
      ...prev,
      subjects: prev.subjects
        .filter((s) => s.id !== id)
        .map((s) => (s.parentPlaceId === id ? { ...s, parentPlaceId: undefined } : s)),
      events: prev.events.map((e) => (e.placeId === id ? { ...e, placeId: undefined } : e)),
      reviews: prev.reviews.map((r) => (r.subjectId === id ? { ...r, subjectId: undefined } : r)),
      preferences: prev.preferences.map((p) =>
        p.subjectId === id ? { ...p, subjectId: undefined } : p
      ),
    }));
  };

  // --- Reviews ---
  const createReview: StoreContextValue['createReview'] = (input) => {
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
    setData((prev) => ({ ...prev, reviews: [next, ...prev.reviews] }));
    return next;
  };

  const updateReview: StoreContextValue['updateReview'] = (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    setData((prev) => ({
      ...prev,
      reviews: prev.reviews.map((r) =>
        r.id === id ? { ...r, ...patch, updatedBy: who, updatedAt: now } : r
      ),
    }));
  };

  const deleteReview: StoreContextValue['deleteReview'] = (id) => {
    setData((prev) => ({
      ...prev,
      reviews: prev.reviews.filter((r) => r.id !== id),
    }));
  };

  // --- Preferences ---
  const createPreference: StoreContextValue['createPreference'] = (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const next: PreferenceRecord = {
      ...input,
      id: uid('pref'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => ({ ...prev, preferences: [next, ...prev.preferences] }));
    return next;
  };

  const updatePreference: StoreContextValue['updatePreference'] = (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    setData((prev) => ({
      ...prev,
      preferences: prev.preferences.map((p) =>
        p.id === id ? { ...p, ...patch, updatedBy: who, updatedAt: now } : p
      ),
    }));
  };

  const deletePreference: StoreContextValue['deletePreference'] = (id) => {
    setData((prev) => ({
      ...prev,
      preferences: prev.preferences.filter((p) => p.id !== id),
    }));
  };

  // --- Wishlist ---
  const createWishlist: StoreContextValue['createWishlist'] = (input) => {
    const now = new Date().toISOString();
    const who = actor();
    const next: WishlistRecord = {
      ...input,
      id: uid('wish'),
      createdBy: who,
      updatedBy: who,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => ({ ...prev, wishlist: [next, ...prev.wishlist] }));
    return next;
  };

  const updateWishlist: StoreContextValue['updateWishlist'] = (id, patch) => {
    const now = new Date().toISOString();
    const who = actor();
    setData((prev) => ({
      ...prev,
      wishlist: prev.wishlist.map((w) =>
        w.id === id ? { ...w, ...patch, updatedBy: who, updatedAt: now } : w
      ),
    }));
  };

  const toggleWishlistStatus: StoreContextValue['toggleWishlistStatus'] = (id) => {
    const now = new Date().toISOString();
    const who = actor();
    setData((prev) => ({
      ...prev,
      wishlist: prev.wishlist.map((w) =>
        w.id === id
          ? {
              ...w,
              status: w.status === 'pending' ? 'acquired' : 'pending',
              updatedBy: who,
              updatedAt: now,
            }
          : w
      ),
    }));
  };

  const deleteWishlist: StoreContextValue['deleteWishlist'] = (id) => {
    setData((prev) => ({
      ...prev,
      wishlist: prev.wishlist.filter((w) => w.id !== id),
    }));
  };

  // --- Tags ---
  const createTag: StoreContextValue['createTag'] = (rawName) => {
    const clean = rawName.trim().toLowerCase();
    const existing = data.tags.find((t) => t.name.toLowerCase() === clean);
    if (existing) return existing;
    const next: TagRecord = { id: uid('tag'), name: clean };
    setData((prev) => ({ ...prev, tags: [...prev.tags, next] }));
    return next;
  };

  const renameTag: StoreContextValue['renameTag'] = (id, rawName) => {
    const clean = rawName.trim().toLowerCase();
    if (!clean) return;
    setData((prev) => ({
      ...prev,
      tags: prev.tags.map((t) => (t.id === id ? { ...t, name: clean } : t)),
    }));
  };

  const deleteTag: StoreContextValue['deleteTag'] = (id) => {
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
  };

  return (
    <StoreContext.Provider
      value={{
        data,
        profiles,
        currentUserId,
        login,
        quickLogin,
        logout,
        switchMember,
        updateProfile,
        requestPasswordReset,
        resetDemoData,
        createEvent,
        updateEvent,
        toggleEventStatus,
        deleteEvent,
        createSubject,
        updateSubject,
        deleteSubject,
        createReview,
        updateReview,
        deleteReview,
        createPreference,
        updatePreference,
        deletePreference,
        createWishlist,
        updateWishlist,
        toggleWishlistStatus,
        deleteWishlist,
        createTag,
        renameTag,
        deleteTag,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
