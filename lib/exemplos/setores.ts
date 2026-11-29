// Valores de exemplo da tela Setores (SCRUM-46 e SCRUM-48), do quadro Tela-Setores-*: 15:36 de terça 03/11,
// Injetora parada sem motivo há 12 min (último registro 15:24), Montagem com a meta batida e
// Teste & Embalagem pausado há 5 min (Manutenção › Compressor / ar desde 15:31).
import type { CartaoSetorProps, VistaSetoresProps } from "@/components/vistas/VistaSetores";
import type { EstadoDe } from "@/lib/telas/registro";

const RELOGIO = "Terça, 03/11 · 15:36";

const INJ: CartaoSetorProps = {
  setorId: "inj",
  nome: "Injetora",
  valor: 240,
  meta: 270,
  pct: 89,
  faltam: 30,
  acima: null,
  ritmo: 29,
  previsao: "16:38",
  parada: null,
};

const MON: CartaoSetorProps = {
  setorId: "mon",
  nome: "Montagem",
  valor: 387,
  meta: 270,
  pct: 143,
  faltam: null,
  acima: 117,
  ritmo: 45,
  previsao: "batida",
  parada: null,
};

const TES: CartaoSetorProps = {
  setorId: "tes",
  nome: "Teste & Embalagem",
  valor: 0,
  meta: 270,
  pct: 0,
  faltam: 270,
  acima: null,
  ritmo: null,
  previsao: "—",
  parada: null,
};

const INJ_PARADA: CartaoSetorProps = {
  ...INJ,
  parada: { tipo: "parado_sem_motivo", desde: "2026-11-03T18:24:00.000Z", minutos: 12 },
};

const TES_PAUSADO: CartaoSetorProps = {
  ...TES,
  parada: { tipo: "pausado", motivo: "Manutenção › Compressor / ar", desde: "2026-11-03T18:31:00.000Z", minutos: 5 },
};

const MON_PAUSADO: CartaoSetorProps = {
  ...MON,
  parada: {
    tipo: "pausado",
    motivo: "Falta de material › Placas da Injetora com um motivo comprido",
    desde: "2026-11-03T18:20:00.000Z",
    minutos: 16,
  },
};

export const setores: Record<EstadoDe<"setores">, VistaSetoresProps> = {
  padrao: { estado: "pronto", relogioFixo: RELOGIO, setores: [INJ_PARADA, MON, TES_PAUSADO] },
  "sem-parada": { estado: "pronto", relogioFixo: RELOGIO, setores: [INJ, MON, TES] },
  "tres-parados": { estado: "pronto", relogioFixo: RELOGIO, setores: [INJ_PARADA, MON_PAUSADO, TES_PAUSADO] },
  carregando: { estado: "carregando", relogioFixo: RELOGIO, setores: [] },
  erro: {
    estado: "erro",
    relogioFixo: RELOGIO,
    setores: [INJ, MON, TES].map((s) => ({
      ...s,
      valor: null,
      meta: null,
      pct: null,
      faltam: null,
      acima: null,
      ritmo: null,
      previsao: "—",
    })),
  },
};
