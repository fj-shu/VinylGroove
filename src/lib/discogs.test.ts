import { describe, expect, it } from 'vitest';
import { normalizeRelease, durationSeconds, discogsId, DISCOGS_FILTERS } from './discogs';

describe('Discogs catalog', () => {
  it('preserves the real track positions including additional vinyl sides and missing durations', () => {
    const r = normalizeRelease({ id: 5882874, title: 'No Count', artists: [{ name: 'Eiji Kitamura' }], tracklist: [
      { position: 'A1', title: "One O’ Clock Jump", duration: '' },
      { position: 'B1', title: "Jumpin’ At The Woodside", duration: '3:21' },
      { position: 'C1', title: 'Bonus', duration: '' },
    ] });
    expect(r.artist).toBe('Eiji Kitamura');
    expect(r.tracklist?.map((t) => t.position)).toEqual(['A1', 'B1', 'C1']);
    expect(r.sides.A[0]?.seconds).toBe(0);
    expect(r.sides.B[0]?.seconds).toBe(201);
  });
  it('uses stable release IDs without treating them as demo IDs', () => {
    expect(discogsId('discogs:5882874')).toBe(5882874);
    expect(discogsId('starter.jazz.1')).toBeNull();
  });
  it('keeps authentic image URLs and excludes imaginary durations', () => {
    expect(normalizeRelease({ id: 1, title: 'Artist - Album', cover_image: 'https://i.discogs.com/cover.jpeg' }).coverUrl).toBe('https://i.discogs.com/cover.jpeg');
    expect(durationSeconds('')).toBe(0);
    expect(DISCOGS_FILTERS['City Pop']).toEqual({ style: 'City Pop' });
  });
});