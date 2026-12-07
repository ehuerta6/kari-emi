export type CozyTab = 'home' | 'timeline' | 'places' | 'movies' | 'reviews' | 'profiles' | 'manage';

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
  if (firstSegment === 'reviews') return { tab: 'reviews', subjectId: null };
  if (firstSegment === 'profiles') return { tab: 'profiles', subjectId: null };
  if (firstSegment === 'manage') return { tab: 'manage', subjectId: null };
  if (firstSegment === 'places') {
    return { tab: 'places', subjectId: rest ? safeDecodeSegment(rest) : null };
  }
  if (firstSegment === 'movies') {
    return { tab: 'movies', subjectId: rest ? safeDecodeSegment(rest) : null };
  }
  return { tab: 'home', subjectId: null };
}

export function buildHashRoute(tab: CozyTab, subjectId: string | null): string {
  if ((tab === 'places' || tab === 'movies') && subjectId) {
    return `#/${tab}/${encodeURIComponent(subjectId)}`;
  }
  return `#/${tab}`;
}
