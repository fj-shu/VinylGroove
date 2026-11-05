import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { GENRES } from './records';
import { DISCOGS_FILTERS, normalizeRelease, type DiscogsRelease } from './discogs';
import { discogsRequest } from './discogs.server';

export const getTokyoCrate = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ genre: z.enum(GENRES), page: z.number().int().min(1).max(20) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const params = new URLSearchParams({ type: 'release', format: 'Vinyl', country: 'Japan', per_page: '12', page: String(data.page), ...DISCOGS_FILTERS[data.genre] });
      const result = await discogsRequest<{ results: DiscogsRelease[]; pagination: { pages: number; items: number } }>(`/database/search?${params}`);
      return { records: result.results.map((r) => normalizeRelease(r, data.genre)), pages: Math.min(20, result.pagination.pages), total: result.pagination.items, error: null as string | null };
    } catch (error) {
      return { records: [], pages: 0, total: 0, error: error instanceof Error ? error.message : 'Discogs is unavailable.' };
    }
  });

export const getDiscogsRelease = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ id: z.number().int().positive().max(999999999) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const result = await discogsRequest<DiscogsRelease>(`/releases/${data.id}`);
      const genre = GENRES.find((g) => DISCOGS_FILTERS[g].genre && result.genres?.includes(DISCOGS_FILTERS[g].genre ?? '')) ?? 'World';
      return { record: normalizeRelease(result, genre), error: null as string | null };
    } catch (error) {
      return { record: null, error: error instanceof Error ? error.message : 'Discogs is unavailable.' };
    }
  });