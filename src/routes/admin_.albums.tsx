import { localizeMeta } from "@/lib/localization";
import { createFileRoute } from "@tanstack/react-router";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminAlbumLibrary } from "@/components/admin/AdminAlbums";
export const Route = createFileRoute("/admin_/albums")({
  head: ({ match }) => ({
    meta: localizeMeta(match.context.language, [
      { title: "Manage albums — VinylGroove" },
      { name: "robots", content: "noindex" },
    ]),
  }),
  component: () => (
    <AdminShell>
      <AdminAlbumLibrary />
    </AdminShell>
  ),
});
