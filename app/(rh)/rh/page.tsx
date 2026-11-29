import { redirect } from "next/navigation";

// /rh abre na tela inicial do RH, Agora (SCRUM-66 CA1).
export default function PaginaRH() {
  redirect("/rh/agora");
}
