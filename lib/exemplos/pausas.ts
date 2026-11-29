// Catálogo de pausas de exemplo (galeria), montado do catálogo do seed: o mesmo texto que o tablet lê do banco.
import { CATEGORIAS_DE_PAUSA, MOTIVOS_DE_PAUSA } from "../db/catalogo-pausas";
import type { CategoriaDePausa } from "../consultas/setor";
import type { SetorId } from "../dominio/tablets";

/** Id estável de motivo de exemplo (o nome vira o fim do UUID). */
const idDoMotivo = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;

export function catalogoDeExemplo(setor: SetorId): CategoriaDePausa[] {
  let n = 0;
  return CATEGORIAS_DE_PAUSA.map((c) => {
    const porSetor = MOTIVOS_DE_PAUSA[c.id] ?? {};
    const nomes = [...(porSetor[setor] ?? []), ...(porSetor.comum ?? [])];
    return {
      id: c.id,
      nome: c.nome,
      pergunta: c.pergunta,
      cor: c.cor,
      icone: c.icone,
      planejada: Boolean(c.planejada),
      motivos: nomes.map((nome) => ({ id: idDoMotivo(++n), nome })),
    };
  });
}
