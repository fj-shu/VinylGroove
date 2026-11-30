import { createFileRoute } from "@tanstack/react-router";
import { AdminLoginPage } from "@/components/admin/AdminShell";
export const Route = createFileRoute("/admin_/login")({
  head: () => ({
    meta: [{ title: "Administrator — VinylGroove" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminLoginPage,
});
