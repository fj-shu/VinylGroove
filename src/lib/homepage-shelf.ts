import type { Record as VinylRecord } from "./records";

// Work only with the public shop's real records and preserve their catalog IDs.
export function sampleShelfRecords(records: VinylRecord[], limit = 10, random = Math.random) {
  const unique = [...new Map(records.map((record) => [record.id, record])).values()];
  for (let i = unique.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [unique[i], unique[j]] = [unique[j]!, unique[i]!];
  }
  return unique.slice(0, Math.max(0, limit));
}
