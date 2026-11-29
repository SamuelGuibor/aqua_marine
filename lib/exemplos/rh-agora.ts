// Valores de exemplo da tela RH · Agora (SCRUM-67 e SCRUM-68), dos quadros RH2-Agora-*: terça 10/11/2026, 09:49:57.
// Injetora 3 m: 76 boas, 3 perdas, 0 vazios (lote 3 m aberto). Montagem: Helena (Mesa 1 · 2 m · 44 e Mesa 2 · 3 m
// · 21), Maiara (Mesa 3 · 3 m · 54), Maria (Mesa 4 · 3 m · 39), Daniel (sem mesa · 3 m · 3); Mesas 5 e 6 vagas.
// Teste & Embalagem 3 m: 12 pacotes (120 embaladas), 7 caninho, 12 cabeçote; pausado no café há 4 min. Estoque 3 m:
// 384 pacotes. Sem banco: a galeria, os testes das contas e o teste de integração (que grava o mesmo dia no PGlite).
import type { GaleriaAgoraProps } from "@/components/vistas/GaleriaAgora";
import type { ResumoSetor } from "@/lib/consultas/agora";
import type { AgoraRH, DetalheAgora, LinhaDoAgora } from "@/lib/consultas/agora-rh";
import { pctBarra, pctMeta } from "@/lib/dominio/metas";
import type { SetorId } from "@/lib/dominio/tablets";
import type { EstadoDe } from "@/lib/telas/registro";

export const DIA_EXEMPLO = "2026-11-10";
/** 09:49:57 em São Paulo. */
export const AGORA_EXEMPLO = "2026-11-10T12:49:57.000Z";
export const RELOGIO_EXEMPLO = "09:49";

export const MEDIDAS_EXEMPLO: DetalheAgora["medidas"] = [
  { id: 1, comprimentoM: 2, areaM2: 1, ordem: 1 },
  { id: 2, comprimentoM: 3, areaM2: 1.5, ordem: 2 },
  { id: 3, comprimentoM: 4, areaM2: 2, ordem: 3 },
  { id: 4, comprimentoM: 5, areaM2: 2.5, ordem: 4 },
];

const OP = { helena: "op-helena", maiara: "op-maiara", maria: "op-maria", daniel: "op-daniel" } as const;

export const MESAS_EXEMPLO: DetalheAgora["mesas"] = [
  { id: "mesa-1", numero: 1, operadoraId: OP.helena, operadoraNome: "Helena", medidaId: 1 },
  { id: "mesa-2", numero: 2, operadoraId: OP.helena, operadoraNome: "Helena", medidaId: 2 },
  { id: "mesa-3", numero: 3, operadoraId: OP.maiara, operadoraNome: "Maiara", medidaId: 2 },
  { id: "mesa-4", numero: 4, operadoraId: OP.maria, operadoraNome: "Maria", medidaId: 2 },
  { id: "mesa-5", numero: 5, operadoraId: null, operadoraNome: null, medidaId: null },
  { id: "mesa-6", numero: 6, operadoraId: null, operadoraNome: null, medidaId: null },
];

const mon = (mesaId: string | null, operadoraId: string, operadoraNome: string, medidaId: number, placas: number, ultimoEm: string) => ({
  mesaId,
  operadoraId,
  operadoraNome,
  medidaId,
  placas,
  ultimoEm,
});

export const MONTAGEM_EXEMPLO: DetalheAgora["montagem"] = [
  mon("mesa-1", OP.helena, "Helena", 1, 44, "2026-11-10T12:41:02.000Z"),
  mon("mesa-2", OP.helena, "Helena", 2, 21, "2026-11-10T12:47:30.000Z"),
  mon("mesa-3", OP.maiara, "Maiara", 2, 54, "2026-11-10T12:49:12.000Z"),
  mon("mesa-4", OP.maria, "Maria", 2, 39, "2026-11-10T12:48:40.000Z"),
  mon(null, OP.daniel, "Daniel", 2, 3, "2026-11-10T11:20:00.000Z"),
];

const linha = (tipo: LinhaDoAgora["tipo"], medidaId: number, quantidade: number, placas: number, ciclos: number): LinhaDoAgora => ({
  tipo,
  medidaId,
  quantidade,
  placas,
  ciclos,
});

export const LINHAS_EXEMPLO: DetalheAgora["linhas"] = {
  // Boa de 2 ciclos: 1 placa e 2 ciclos por toque; perda: 1 ciclo (lib/dominio/injetora).
  inj: [linha("inj_boa2", 2, 76, 76, 152), linha("inj_perda_cab_meio", 2, 2, 2, 2), linha("inj_perda_can_total", 2, 1, 1, 1)],
  mon: [linha("mon_placa", 1, 44, 44, 0), linha("mon_placa", 2, 117, 117, 0)],
  tes: [linha("tes_pacote", 2, 12, 120, 0), linha("tes_defeito_caninho", 2, 7, 7, 0), linha("tes_defeito_cabecote", 2, 12, 12, 0)],
};

const NOMES: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Embalagem" };
const UNIDADES: Record<SetorId, string> = { inj: "boas", mon: "montadas", tes: "embaladas" };

function setor(setorId: SetorId, valor: number, extra: Partial<ResumoSetor> = {}): ResumoSetor {
  const meta = extra.meta ?? 270;
  return {
    setorId,
    nome: NOMES[setorId],
    unidade: UNIDADES[setorId],
    valor,
    meta,
    pct: pctMeta(valor, meta),
    pctBarra: pctBarra(valor, meta),
    faltam: valor < meta ? meta - valor : null,
    acima: valor >= meta ? valor - meta : null,
    ritmo: null,
    previsao: "—",
    situacao: valor > 0 ? "rodando" : "sem_producao",
    pausaCategoria: null,
    paradoDesde: null,
    parada: null,
    versao: 1,
    porMedida: [],
    primeiroEm: valor > 0 ? "2026-11-10T10:16:30.000Z" : null,
    ultimoEm: null,
    ...extra,
  };
}

const PAUSA_CAFE: Partial<ResumoSetor> = {
  situacao: "pausado",
  pausaCategoria: "Refeição",
  parada: { tipo: "pausado", categoria: "Refeição", motivo: "café", desde: "2026-11-10T12:45:30.000Z", planejada: true },
};

/** O dia do protótipo. */
export function agoraDeExemplo(): AgoraRH {
  return {
    dia: DIA_EXEMPLO,
    atualizadoEm: AGORA_EXEMPLO,
    versao: `${DIA_EXEMPLO}:1.1.1~m270.270.270`,
    setores: [
      setor("inj", 76, { ultimoEm: "2026-11-10T12:49:40.000Z" }),
      setor("mon", 161, { ultimoEm: "2026-11-10T12:49:12.000Z" }),
      setor("tes", 120, { ...PAUSA_CAFE, ultimoEm: "2026-11-10T12:45:41.000Z" }),
    ],
    detalhe: {
      medidas: MEDIDAS_EXEMPLO,
      linhas: LINHAS_EXEMPLO,
      lotes: { inj: 2, tes: 2 },
      pausasInjetora: [],
      fechadaEm: { inj: null, mon: null, tes: null },
      mesas: MESAS_EXEMPLO,
      montagem: MONTAGEM_EXEMPLO,
      estoque: [
        { medidaId: 1, pacotes: null, placas: null },
        { medidaId: 2, pacotes: 384, placas: 3840 },
        { medidaId: 3, pacotes: null, placas: null },
        { medidaId: 4, pacotes: null, placas: null },
      ],
    },
  };
}

/** Nenhum registro hoje nos três setores (o estoque continua: não depende do dia). */
export function agoraSemProducao(): AgoraRH {
  const base = agoraDeExemplo();
  return {
    ...base,
    setores: (["inj", "mon", "tes"] as const).map((s) => setor(s, 0)),
    detalhe: { ...base.detalhe, linhas: { inj: [], mon: [], tes: [] }, montagem: [], lotes: { inj: null, tes: 2 } },
  };
}

/** Injetora acima da meta (302 de 270 = 112%) e Montagem parada sem motivo há 12 min. */
export function agoraMetaBatida(): AgoraRH {
  const base = agoraDeExemplo();
  return {
    ...base,
    setores: [
      setor("inj", 302, { ultimoEm: "2026-11-10T12:49:40.000Z" }),
      setor("mon", 161, {
        situacao: "parado_sem_motivo",
        paradoDesde: "2026-11-10T12:37:12.000Z",
        parada: {
          tipo: "parado_sem_motivo",
          desde: "2026-11-10T12:37:12.000Z",
          avisoEm: "2026-11-10T12:52:12.000Z",
          minutosLimite: 15,
        },
        ultimoEm: "2026-11-10T12:37:12.000Z",
      }),
      base.setores[2],
    ],
    detalhe: {
      ...base.detalhe,
      linhas: { ...base.detalhe.linhas, inj: [linha("inj_boa2", 2, 302, 302, 604), ...base.detalhe.linhas.inj.slice(1)] },
    },
  };
}

/** Metas diferentes por setor (a legenda vira "% da meta do dia"). */
export function agoraMetasDiferentes(): AgoraRH {
  const base = agoraDeExemplo();
  return {
    ...base,
    setores: [
      setor("inj", 76, { meta: 300, ultimoEm: base.setores[0].ultimoEm }),
      base.setores[1],
      base.setores[2],
    ],
  };
}

/** Limite: números de 4 dígitos, nome comprido, 8 mesas e 6 operadoras, os três setores parados ou pausados. */
export function agoraNoLimite(): AgoraRH {
  const base = agoraDeExemplo();
  const nomes = ["Maria Aparecida dos Santos", "Helena", "Maiara", "Josefa", "Antônia", "Daniel"];
  const mesas = Array.from({ length: 8 }, (_, i) => ({
    id: `mesa-${i + 1}`,
    numero: i + 1,
    operadoraId: i < 5 ? `op-${i}` : null,
    operadoraNome: i < 5 ? nomes[i] : null,
    medidaId: i < 5 ? (i % 4) + 1 : null,
  }));
  const montagem = nomes.map((nome, i) =>
    mon(i < 5 ? `mesa-${i + 1}` : null, `op-${i}`, nome, (i % 4) + 1, 1200 - i * 150, "2026-11-10T12:49:12.000Z"),
  );
  const totalMon = montagem.reduce((n, l) => n + l.placas, 0);
  const parado = (desde: string): Partial<ResumoSetor> => ({
    situacao: "parado_sem_motivo",
    paradoDesde: desde,
    parada: { tipo: "parado_sem_motivo", desde, avisoEm: desde, minutosLimite: 10 },
  });
  return {
    ...base,
    setores: [
      setor("inj", 1346, { ...parado("2026-11-10T11:02:00.000Z"), ultimoEm: "2026-11-10T11:02:00.000Z" }),
      setor("mon", totalMon, { ...parado("2026-11-10T12:20:00.000Z"), ultimoEm: "2026-11-10T12:20:00.000Z" }),
      setor("tes", 1180, {
        situacao: "pausado",
        parada: {
          tipo: "pausado",
          categoria: "Manutenção",
          motivo: "Compressor / ar com um motivo bem comprido",
          desde: "2026-11-10T11:40:00.000Z",
          planejada: false,
        },
        ultimoEm: "2026-11-10T11:40:00.000Z",
      }),
    ],
    detalhe: {
      ...base.detalhe,
      linhas: {
        inj: [linha("inj_boa2", 1, 700, 700, 1400), linha("inj_boa2", 2, 646, 646, 1292), linha("inj_perda_cab_total", 2, 31, 31, 31), linha("inj_vazio", 2, 12, 0, 12)],
        mon: [1, 2, 3, 4].map((m) => linha("mon_placa", m, montagem.filter((l) => l.medidaId === m).reduce((n, l) => n + l.placas, 0), montagem.filter((l) => l.medidaId === m).reduce((n, l) => n + l.placas, 0), 0)),
        tes: [linha("tes_pacote", 1, 60, 600, 0), linha("tes_pacote", 2, 58, 580, 0), linha("tes_defeito_caninho", 2, 104, 104, 0), linha("tes_defeito_cabecote", 1, 99, 99, 0)],
      },
      mesas,
      montagem,
      estoque: base.detalhe.estoque.map((e) => ({ ...e, pacotes: e.medidaId === 2 ? 12384 : e.pacotes, placas: e.medidaId === 2 ? 123840 : e.placas })),
    },
  };
}

// ---------------------------------------------------------------------------
// Estados da galeria (lib/telas/registro.ts, "rh-agora")
// ---------------------------------------------------------------------------


const base = (dados: AgoraRH | null, extra: Partial<GaleriaAgoraProps> = {}): GaleriaAgoraProps => ({
  dados,
  falhou: false,
  lidoEm: AGORA_EXEMPLO,
  medida: null,
  setor: null,
  relogioFixo: RELOGIO_EXEMPLO,
  ...extra,
});

export const rhAgora: Record<EstadoDe<"rh-agora">, GaleriaAgoraProps> = {
  padrao: base(agoraDeExemplo()),
  "sem-producao": base(agoraSemProducao()),
  "medida-2": base(agoraDeExemplo(), { medida: 2 }),
  "medida-3": base(agoraDeExemplo(), { medida: 3 }),
  "meta-batida": base(agoraMetaBatida()),
  "metas-diferentes": base(agoraMetasDiferentes()),
  dica: base(agoraDeExemplo(), { dicaInicial: "area" }),
  folha: base(agoraDeExemplo(), { medida: 3, folhaInicial: true }),
  "sem-atualizar": base(agoraDeExemplo(), { falhou: true }),
  carregando: base(null, { lidoEm: null }),
  erro: base(null, { lidoEm: null, falhou: true }),
  limite: base(agoraNoLimite()),
  // SCRUM-68: setor em foco (PC realce, tablet um painel, celular tela cheia).
  "foco-inj": base(agoraDeExemplo(), { setor: "inj" }),
  "foco-mon": base(agoraDeExemplo(), { setor: "mon" }),
  "foco-tes": base(agoraDeExemplo(), { setor: "tes" }),
  "foco-mon-3m": base(agoraDeExemplo(), { setor: "mon", medida: 3 }),
};
