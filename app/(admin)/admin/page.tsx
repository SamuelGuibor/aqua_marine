import { redirect } from "next/navigation";

// /admin abre na primeira aba (SCRUM-41).
export default function PaginaAdmin() {
  redirect("/admin/tablets");
}
