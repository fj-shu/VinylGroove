import { hash, type Genre, type Record as VinylRecord } from './records';

export type DiscogsTrack = { position: string; title: string; duration: string; type_?: string; sub_tracks?: DiscogsTrack[] };
export type DiscogsRelease = {
  id: number; title: string; year?: number | string; country?: string;
  artists?: { name: string; anv?: string; join?: string }[];
  genres?: string[]; style?: string[]; styles?: string[];
  label?: string[]; labels?: { name: string }[];
  cover_image?: string; thumb?: string;
  images?: { uri: string; type: string }[];
  tracklist?: DiscogsTrack[];
};

export const DISCOGS_FILTERS: Record<Genre, { genre?: string; style?: string }> = {
  Jazz: { genre: 'Jazz' }, 'Soul & Funk': { genre: 'Funk / Soul' },
  Rock: { genre: 'Rock' }, Electronic: { genre: 'Electronic' },
  'Hip-Hop': { genre: 'Hip Hop' }, Folk: { genre: 'Folk, World, & Country', style: 'Folk' },
  Ambient: { genre: 'Electronic', style: 'Ambient' }, World: { genre: 'Folk, World, & Country' },
  'City Pop': { style: 'City Pop' }, Classical: { genre: 'Classical' },
  Pop: { genre: 'Pop' }, 'R&B': { genre: 'Funk / Soul', style: 'Rhythm & Blues' },
};

export function durationSeconds(value: string): number {
  if (!/^\d+:\d{2}(?::\d{2})?$/.test(value)) return 0;
  return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export function normalizeRelease(data: DiscogsRelease, genre: Genre = 'Jazz'): VinylRecord {
  const separator = data.title.indexOf(' - ');
  const artist = data.artists?.map((a) => `${a.anv || a.name}${a.join ? ` ${a.join}` : ''}`).join(' ')
    || (separator >= 0 ? data.title.slice(0, separator) : 'Unknown artist');
  const title = data.artists ? data.title : separator >= 0 ? data.title.slice(separator + 3) : data.title;
  const tracklist = (data.tracklist ?? []).flatMap((t) => t.sub_tracks?.length ? t.sub_tracks : t.type_ === 'heading' ? [] : [t]);
  const tracksFor = (side: string) => tracklist.filter((t) => t.position.startsWith(side)).map((t) => ({
    title: t.title, seconds: durationSeconds(t.duration), seed: hash(`${data.id}-${t.position}`),
  }));
  return {
    id: `discogs:${data.id}`, title, artist, year: Number(data.year) || 0, genre,
    colors: ['#6b3a2a', '#cd7f32', '#e8c07a'], pattern: 0,
    sides: { A: tracksFor('A'), B: tracksFor('B') },
    label: data.labels?.[0]?.name || data.label?.[0] || '',
    source: 'discogs', coverUrl: data.images?.find((i) => i.type === 'primary')?.uri || data.cover_image || data.images?.[0]?.uri || data.thumb || '',
    country: data.country || '', discogsUrl: `https://www.discogs.com/release/${data.id}`,
    tracklist: tracklist.map(({ position, title: trackTitle, duration }) => ({ position, title: trackTitle, duration })),
  };
}

export function discogsId(id: string): number | null {
  const match = /^discogs:(\d+)$/.exec(id);
  return match?.[1] ? Number(match[1]) : null;
}