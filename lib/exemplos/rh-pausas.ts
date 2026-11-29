// Estados da galeria da tela RH · Pausas (lib/telas/registro.ts, "rh-pausas"), com os dados de rh-pausas-dados.ts.
import type { GaleriaPausasProps } from "@/components/vistas/GaleriaPausas";
import type { EstadoDe } from "@/lib/telas/registro";

import type { PausaDeExemplo } from "./rh-pausas-dados";
import {
  categoriasDeExemplo,
  configDeExemplo,
  dadosPausasDeExemplo,
  horaDoDia,
  DIA_PAUSAS,
  ID_MOLDE_INJ,
  ID_SEM_MOTIVO_INJ,
  PAUSAS_DE_HOJE,
  resumoDeExemplo,
  setorDoResumo,
} from "./rh-pausas-dados";

export const RELOGIO_PAUSAS = "09:49";

/** Id do motivo "Ferramenta" da Montagem no catálogo de exemplo. */
const FERRAMENTA_MON = categoriasDeExemplo()
  .find((c) => c.id === "manutencao")!
  .motivos.find((m) => m.nome === "Ferramenta" && m.setorId === "mon")!.id;

/** Id do motivo "Molde" da Injetora no catálogo de exemplo. */
const MOLDE_INJ = categoriasDeExemplo()
  .find((c) => c.id === "manutencao")!
  .motivos.find((m) => m.nome === "Molde" && m.setorId === "inj")!.id;

const base = (extra: Partial<GaleriaPausasProps> = {}): GaleriaPausasProps => ({
  dados: dadosPausasDeExemplo(),
  filtros: { periodo: "hoje", setor: null, motivo: null },
  relogioFixo: RELOGIO_PAUSAS,
  ...extra,
});

/** Injetora parada sem motivo desde 09:31 (avisou 09:41) e Montagem sem produção hoje. */
function resumoComParada() {
  const r = resumoDeExemplo();
  return {
    ...r,
    setores: [
      setorDoResumo("inj", {
        situacao: "parado_sem_motivo" as const,
        parada: { tipo: "parado_sem_motivo" as const, desde: horaDoDia(DIA_PAUSAS, "09:31"), avisoEm: horaDoDia(DIA_PAUSAS, "09:41"), minutosLimite: 10 },
        ultimoEm: horaDoDia(DIA_PAUSAS, "09:31"),
      }),
      setorDoResumo("mon", { situacao: "sem_producao", valor: 0, ultimoEm: null }),
      r.setores[2],
    ],
  };
}

/** Limite: dia cheio, motivos e descrições compridos, vários setores parados. */
function dadosNoLimite() {
  const extra: PausaDeExemplo[] = Array.from({ length: 10 }, (_, i) => ({
    id: `00000000-0000-4000-9400-${String(i + 1).padStart(12, "0")}`,
    setorId: (["inj", "mon", "tes"] as const)[i % 3],
    dia: DIA_PAUSAS,
    inicio: `0${7 + Math.floor(i / 4)}:${String((i % 4) * 12 + 1).padStart(2, "0")}`,
    fim: `0${7 + Math.floor(i / 4)}:${String((i % 4) * 12 + 9).padStart(2, "0")}`,
    origem: i % 2 ? "aviso_sem_resposta" : "operador",
    categoriaId: i % 2 ? null : "energia_ar_agua",
    motivo: i % 2 ? null : "Falta de ar comprimido",
    descricao: i % 2 ? undefined : "Compressor desligou sozinho duas vezes e o técnico da manutenção predial ainda não chegou",
    ...(i % 2 ? { aviso: `0${7 + Math.floor(i / 4)}:${String((i % 4) * 12 + 5).padStart(2, "0")}` } : {}),
  }));
  return dadosPausasDeExemplo([...PAUSAS_DE_HOJE, ...extra]);
}

export const rhPausas: Record<EstadoDe<"rh-pausas">, GaleriaPausasProps> = {
  padrao: base(),
  ontem: base({ filtros: { periodo: "ontem", setor: null, motivo: null } }),
  mes: base({ filtros: { periodo: "mes", setor: null, motivo: null } }),
  montagem: base({ filtros: { periodo: "hoje", setor: "mon", motivo: null } }),
  "ontem-montagem": base({ filtros: { periodo: "ontem", setor: "mon", motivo: null } }),
  "motivo-manutencao": base({ filtros: { periodo: "hoje", setor: null, motivo: "manutencao" } }),
  vazio: base({ dados: dadosPausasDeExemplo([]) }),
  dica: base({ dicaInicial: "avisos" }),
  folha: base({ filtros: { periodo: "ontem", setor: "mon", motivo: null }, folhaInicial: true }),
  "parado-sem-motivo": base({ resumo: resumoComParada() }),
  carregando: base({ dados: null }),
  erro: base({ dados: null, falhou: true }),
  limite: base({ dados: dadosNoLimite() }),
  // SCRUM-78: painel Classificar da parada sem motivo da Injetora (07:52–08:05).
  classificar: base({ classificar: ID_SEM_MOTIVO_INJ }),
  "classificar-manutencao": base({ classificar: ID_SEM_MOTIVO_INJ, escolhaInicial: { categoriaId: "manutencao", motivoId: null } }),
  "classificar-pronto": base({ classificar: ID_SEM_MOTIVO_INJ, escolhaInicial: { categoriaId: "manutencao", motivoId: MOLDE_INJ } }),
  reclassificar: base({ classificar: ID_MOLDE_INJ }),
  // SCRUM-79: painel Motivos e regras, por setor, com rascunho e com o campo "+ motivo" aberto.
  motivos: base({ motivos: {} }),
  "motivos-montagem": base({ motivos: { setorInicial: "mon" } }),
  "motivos-teste": base({ motivos: { setorInicial: "tes" } }),
  "motivos-rascunho": base({
    motivos: {
      setorInicial: "mon",
      rascunhoInicial: {
        minutos: { inj: 20, mon: 15, tes: 15 },
        novos: [{ chave: "esteira", categoriaId: "manutencao", setorId: "mon", nome: "Esteira" }],
        desativar: [FERRAMENTA_MON],
      },
      campoInicial: "falta_material",
    },
  }),
  "regras-salvas": base({ aviso: "Regras salvas", dados: dadosPausasDeExemplo(undefined, { config: configDeExemplo({ inj: 20 }) }) }),
};
