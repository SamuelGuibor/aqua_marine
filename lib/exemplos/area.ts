// Estados da tela Área na galeria. Padrão = quadro Tela-Area-* (240, 387 e 0 de 270, às 15:36 de
// terça, 03/11); os outros vêm do card SCRUM-40 (carregando, erro, vinculado, admin) e dos limites.
import type { LinhaDaArea, ResumoDaArea } from "@/components/entrada/producao";
import type { VistaAreaDeExemploProps } from "@/components/vistas/VistaArea";
import type { EstadoDe } from "@/lib/telas/registro";

const HORA = "Terça, 03/11 · 15:36";
/** 15:36 em São Paulo. */
const ATUALIZADO_EM = "2026-11-03T18:36:00.000Z";
const minutosAntes = (minutos: number) => new Date(Date.parse(ATUALIZADO_EM) - minutos * 60_000).toISOString();

const pct = (valor: number, meta: number) => Math.min(100, Math.round((valor / meta) * 100));

function linha(
  setorId: LinhaDaArea["setorId"],
  nome: string,
  valor: number,
  situacao: LinhaDaArea["situacao"],
  extra: Partial<LinhaDaArea> = {},
): LinhaDaArea {
  const meta = extra.meta ?? 270;
  return {
    setorId,
    nome,
    valor,
    meta,
    pctBarra: pct(valor, meta),
    situacao,
    pausaCategoria: null,
    paradoDesde: null,
    ...extra,
  };
}

const resumo = (setores: LinhaDaArea[]): ResumoDaArea => ({ setores, atualizadoEm: ATUALIZADO_EM });

const PROTOTIPO = resumo([
  linha("inj", "Injetora", 240, "parado_sem_motivo", { paradoDesde: minutosAntes(12) }),
  linha("mon", "Montagem", 387, "rodando"),
  linha("tes", "Teste & Embalagem", 0, "pausado", { pausaCategoria: "Manutenção" }),
]);

const base: Omit<VistaAreaDeExemploProps, "producao"> = { hora: HORA, aparelho: null, admin: false };

export const area: Record<EstadoDe<"area">, VistaAreaDeExemploProps> = {
  padrao: { ...base, producao: { estado: "pronto", resumo: PROTOTIPO } },
  "sem-producao": {
    ...base,
    producao: {
      estado: "pronto",
      resumo: resumo([
        linha("inj", "Injetora", 0, "sem_producao"),
        linha("mon", "Montagem", 0, "sem_producao"),
        linha("tes", "Teste & Embalagem", 0, "sem_producao"),
      ]),
    },
  },
  carregando: { ...base, producao: { estado: "carregando" } },
  erro: { ...base, producao: { estado: "erro" } },
  vinculado: {
    ...base,
    aparelho: { nome: "Tablet Montagem 1", setorNome: "Montagem" },
    producao: { estado: "pronto", resumo: PROTOTIPO },
  },
  admin: { ...base, admin: true, producao: { estado: "pronto", resumo: PROTOTIPO } },
  "acima-da-meta": {
    ...base,
    producao: {
      estado: "pronto",
      resumo: resumo([
        linha("inj", "Injetora", 1346, "rodando"),
        linha("mon", "Montagem", 387, "rodando"),
        linha("tes", "Teste & Embalagem", 270, "rodando"),
      ]),
    },
  },
  // Tudo que estica a linha ao mesmo tempo: dois setores parados com texto comprido, metas
  // diferentes (o rótulo perde a meta), número grande, aparelho com nome comprido e o link Admin.
  limite: {
    hora: "Quarta, 30/12 · 23:59",
    admin: true,
    aparelho: { nome: "Tablet da bancada de montagem dos fundos 2", setorNome: "Teste & Embalagem" },
    producao: {
      estado: "pronto",
      resumo: resumo([
        linha("inj", "Injetora", 12345, "parado_sem_motivo", { meta: 300, paradoDesde: minutosAntes(135) }),
        linha("mon", "Montagem", 88, "pausado", { pausaCategoria: "Troca de molde e regulagem da máquina" }),
        linha("tes", "Teste & Embalagem", 1, "pausado", { meta: 250, pausaCategoria: "Falta de material na linha" }),
      ]),
    },
  },
};
