<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Demo catalog is deterministic: legacy records/stores are regenerated from their id in src/lib/records.ts. Managed curated content uses the async catalog server functions and Supabase; preserve all existing record/store IDs and do not manufacture demo records for unknown managed IDs.
- Collection persists in localStorage via src/lib/collection.ts, loaded after mount. Why: avoids SSR hydration mismatch.
- Managed content writes and private previews must verify the configured ADMIN_USER_ID with Supabase Auth on the server. Keep service-role and Discogs credentials in server-only modules; browser-visible configuration must never include them.
