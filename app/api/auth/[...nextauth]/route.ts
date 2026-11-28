// Rotas do Auth.js (sessão, saída, callback da senha). A tela usa a Server Action `entrar`.
import { handlers } from "@/lib/auth/auth";

export const { GET, POST } = handlers;
