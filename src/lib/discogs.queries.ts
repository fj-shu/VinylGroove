import { queryOptions } from '@tanstack/react-query';
import { getDiscogsRelease, getTokyoCrate } from './discogs.functions';
import type { Genre } from './records';

export const tokyoCrateOptions = (genre: Genre, page = 1) => queryOptions({
  queryKey: ['discogs', 'tokyo~0', genre, page],
  queryFn: () => getTokyoCrate({ data: { genre, page } }), staleTime: 5 * 60 * 1000, retry: false,
});
export const releaseOptions = (id: number) => queryOptions({
  queryKey: ['discogs', 'release', id],
  queryFn: () => getDiscogsRelease({ data: { id } }), staleTime: 5 * 60 * 1000, retry: false,
});