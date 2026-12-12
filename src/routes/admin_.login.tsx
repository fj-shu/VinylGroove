import { localizeMeta } from "@/lib/localization";
import { createFileRoute } from "@tanstack/react-router";
import { AdminLoginPage } from "@/components/admin/AdminShell";
export const Route = createFileRoute("/admin_/login")({
  head: ({ match }) => ({
    meta: localizeMeta(match.context.language, [
      { title: "Administrator — VinylGroove" },
      { name: "robots", content: "noindex" },
    ]),
  }),
  component: AdminLoginPage,
});
