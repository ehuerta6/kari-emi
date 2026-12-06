import { describe, expect, it } from 'vitest';
import { formatUrlLabel, getLocationHref, normalizeExternalUrl } from '../utils/links';

describe('link utilities', () => {
  it('normalizes valid http/https links and rejects empty or non-http input', () => {
    expect(normalizeExternalUrl('https://kariemi.local/item')).toBe('https://kariemi.local/item');
    expect(normalizeExternalUrl('kariemi.local/item')).toBe('https://kariemi.local/item');
    expect(normalizeExternalUrl('ftp://kariemi.local/file')).toBeNull();
    expect(normalizeExternalUrl('   ')).toBeNull();
  });

  it('formats clean host labels for wishlist links', () => {
    expect(formatUrlLabel('https://www.kariemi.local/shop/mug')).toBe('kariemi.local');
  });

  it('builds map search URLs for plain addresses and returns null when blank', () => {
    const href = getLocationHref('214 Mesa Ave, Downtown');
    expect(href).not.toBeNull();
    expect(href).toContain('214%20Mesa%20Ave');
    expect(getLocationHref('')).toBeNull();
  });
});
