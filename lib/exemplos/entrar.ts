// Estados da tela Entrar na galeria. O protótipo só desenha o padrão (Tela-Entrar-*); erro,
// enviando, muitas tentativas e sem conexão vêm do card SCRUM-35.
import type { VistaEntrarProps } from "@/components/vistas/VistaEntrar";
import type { EstadoDe } from "@/lib/telas/registro";

export const entrar: Record<EstadoDe<"entrar">, VistaEntrarProps> = {
  padrao: {},
  erro: { exemplo: { erro: "senha_incorreta" } },
  enviando: { exemplo: { enviando: true } },
  "muitas-tentativas": { exemplo: { erro: "muitas_tentativas" } },
  "sem-conexao": { exemplo: { erro: "sem_conexao" } },
};
