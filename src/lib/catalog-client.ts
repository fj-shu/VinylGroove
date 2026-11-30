import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { withoutExpiredMetadata } from "./catalog-model";
import { catalogQuery } from "./catalog.functions";
import type { CatalogResult, PublicShop } from "./catalog-model";
import type { Record as VinylRecord, Store } from "./records";

export function unwrap<T>(response: CatalogResult<unknown>): T {
  if (!response.ok) throw new Error(response.error);
  return response.value as T;
}
export async function fetchCatalogShops(country: string) {
  return unwrap<Store[]>(await catalogQuery({ data: { kind: "shops", country } }));
}
export async function fetchCatalogShop(id: string) {
  return unwrap<PublicShop | null>(await catalogQuery({ data: { kind: "shop", id } }));
}
export async function fetchCatalogAlbums(ids: string[]) {
  const unique = [...new Set(ids)];
  const records: VinylRecord[] = [];
  for (let i = 0; i < unique.length; i += 100)
    records.push(
      ...unwrap<VinylRecord[]>(
        await catalogQuery({ data: { kind: "albums", ids: unique.slice(i, i + 100) } }),
      ),
    );
  return records;
}
export async function fetchCatalogAlbum(queryClient: QueryClient, id: string) {
  // Collection already fetched these public records. Reuse a fresh batch instead
  // of blocking navigation on another database request for the selected record.
  for (const [key, records] of queryClient.getQueriesData<VinylRecord[]>({
    queryKey: ["catalog", "albums"],
  })) {
    const updated = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
    const record = records?.find((record) => record.id === id);
    const expiry = record?.catalog?.metadataExpiresAt;
    if (record && Date.now() - updated < 60000 && (!expiry || Date.parse(expiry) > Date.now()))
      return record;
  }
  return (await fetchCatalogAlbums([id]))[0] ?? null;
}
export function useCatalogRecords(ids: string[], initialRecords: VinylRecord[] = []) {
  const keys = [...new Set(ids)].sort();
  const query = useQuery({
    queryKey: ["catalog", "albums", keys],
    queryFn: () => fetchCatalogAlbums(keys),
    enabled: !!keys.length,
    staleTime: 60000,
    refetchInterval: 300000,
  });
  const source = query.data ?? initialRecords;
  useMetadataClock(source.map((record) => record.catalog?.metadataExpiresAt));
  const records = new Map(source.map((record) => [record.id, withoutExpiredMetadata(record)]));
  return { ...query, records };
}

export function useMetadataClock(expirations: (string | null | undefined)[]) {
  const [, setClock] = useState(0);
  const nextExpiry = Math.min(
    ...expirations.flatMap((expiry) => {
      const date = Date.parse(expiry ?? "");
      return date > Date.now() ? [date] : [];
    }),
  );
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = setTimeout(
      () => setClock((clock) => clock + 1),
      Math.max(1, nextExpiry - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [nextExpiry]);
}
