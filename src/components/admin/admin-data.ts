import { useQuery } from "@tanstack/react-query";
import { unwrap, useMetadataClock } from "@/lib/catalog-client";
import { adminQuery } from "@/lib/catalog.functions";
import type { CatalogAlbum } from "@/lib/catalog-model";

export function useAdminAlbums() {
  const query = useQuery({
    queryKey: ["admin", "albums"],
    queryFn: async () => unwrap<CatalogAlbum[]>(await adminQuery({ data: { kind: "albums" } })),
    staleTime: 60000,
    refetchInterval: 300000,
  });
  useMetadataClock((query.data ?? []).map((album) => album.metadataExpiresAt));
  return {
    ...query,
    data: query.data?.map((album) =>
      album.metadataExpiresAt && Date.parse(album.metadataExpiresAt) <= Date.now()
        ? { ...album, metadata: null, metadataStatus: "unavailable" as const }
        : album,
    ),
  };
}
