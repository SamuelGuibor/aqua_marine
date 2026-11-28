// Valores de exemplo de Admin › Usuários (SCRUM-43; sem quadro no protótipo).
import type { UsuarioAdmin, VistaAdminUsuariosProps } from "@/components/vistas/VistaAdminUsuarios";
import type { EstadoDe } from "@/lib/telas/registro";

const usuarios: UsuarioAdmin[] = [
  { id: "samuel", nome: "Samuel", papel: "admin", ultimoAcesso: "Hoje, 09:49", ativo: true, voce: true },
  { id: "marta", nome: "Marta (RH)", papel: "rh", ultimoAcesso: "Hoje, 07:12", ativo: true, voce: false },
  { id: "gustavo", nome: "Gustavo", papel: "admin", ultimoAcesso: "Ontem, 18:02", ativo: true, voce: false },
  { id: "joana", nome: "Joana Ferreira", papel: "rh", ultimoAcesso: "03/11/2026, 16:40", ativo: false, voce: false },
  { id: "novo", nome: "Carla", papel: "rh", ultimoAcesso: "Nunca entrou", ativo: true, voce: false },
];

export const adminUsuarios: Record<EstadoDe<"admin-usuarios">, VistaAdminUsuariosProps> = {
  padrao: { usuarios },
  novo: { usuarios, inicial: { modo: "novo" } },
  "erro-senha": { usuarios, inicial: { modo: "novo", nome: "Paula", senha: "1234", erro: "senha_curta" } },
  redefinir: { usuarios, inicial: { usuario: "marta", aberto: "senha" } },
  "confirmar-desativar": { usuarios, inicial: { usuario: "marta", aberto: "desativar" } },
  "erro-desativar": { usuarios, inicial: { usuario: "samuel", aberto: "desativar", erro: "a_si_mesmo" } },
  desativado: { usuarios, inicial: { usuario: "joana" } },
};
