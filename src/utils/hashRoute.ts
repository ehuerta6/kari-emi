export type CozyTab = 'home' | 'timeline' | 'photos' | 'places' | 'movies' | 'reviews' | 'profiles' | 'manage';

function safeDecodeSegment(segment: string): string | null {
  try {
    const decoded = decodeURIComponent(segment).trim();
    return decoded || null;
  } catch {
    return null;
  }
}

export function parseHashRoute(hash: string): { tab: CozyTab; subjectId: string | null } {
  const withoutPrefix = hash.replace(/^#\/?/, '').trim();
  const clean = withoutPrefix.split('?')[0].replace(/\/+$/, '');
  if (!clean) return { tab: 'home', subjectId: null };

  const slashIdx = clean.indexOf('/');
  const firstSegment = (slashIdx === -1 ? clean : clean.slice(0, slashIdx)).toLowerCase();
  const rest = slashIdx === -1 ? '' : clean.slice(slashIdx + 1);

  if (firstSegment === 'home') return { tab: 'home', subjectId: null };
  if (firstSegment === 'timeline') return { tab: 'timeline', subjectId: null };
  // `#/photos` is the original link for the Album tab; keep it working.
  if (firstSegment === 'album' || firstSegment === 'photos') return { tab: 'photos', subjectId: null };
  if (firstSegment === 'profiles') return { tab: 'profiles', subjectId: null };
  if (firstSegment === 'manage') return { tab: 'manage', subjectId: null };
  if (firstSegment === 'reviews') {
    return { tab: 'reviews', subjectId: rest ? safeDecodeSegment(rest) : null };
  }
  if (firstSegment === 'menu-items' || firstSegment === 'items') {
    return { tab: 'reviews', subjectId: rest ? safeDecodeSegment(rest) : null };
  }
  if (firstSegment === 'places') {
    return { tab: 'places', subjectId: rest ? safeDecodeSegment(rest) : null };
  }
  if (firstSegment === 'movies') {
    return { tab: 'movies', subjectId: rest ? safeDecodeSegment(rest) : null };
  }
  return { tab: 'home', subjectId: null };
}

export function buildHashRoute(tab: CozyTab, subjectId: string | null): string {
  if ((tab === 'places' || tab === 'movies' || tab === 'reviews') && subjectId) {
    return `#/${tab}/${encodeURIComponent(subjectId)}`;
  }
  if (tab === 'photos') return '#/album';
  return `#/${tab}`;
}

export type PlacesViewMode = 'list' | 'map';

/** Reads the Places view from `#/places?view=map` (list is the default). */
export function getPlacesViewMode(hash: string): PlacesViewMode {
  const withoutPrefix = hash.replace(/^#\/?/, '');
  const [path, query = ''] = withoutPrefix.split('?');
  if (path.replace(/\/+$/, '').toLowerCase() !== 'places') return 'list';
  return new URLSearchParams(query).get('view') === 'map' ? 'map' : 'list';
}

export function buildPlacesHashRoute(mode: PlacesViewMode): string {
  return mode === 'map' ? '#/places?view=map' : '#/places';
}

export function getSubjectTab(kind: string, isMovie: boolean): CozyTab {
  if (kind === 'place') return 'places';
  if (isMovie) return 'movies';
  return 'reviews';
}

export function buildSubjectHashRoute(
  subjectId: string,
  kind: string,
  isMovie: boolean
): string {
  const encoded = encodeURIComponent(subjectId);
  if (kind === 'place') return `#/places/${encoded}`;
  if (isMovie) return `#/movies/${encoded}`;
  if (kind === 'menu_item') return `#/menu-items/${encoded}`;
  return `#/items/${encoded}`;
}
