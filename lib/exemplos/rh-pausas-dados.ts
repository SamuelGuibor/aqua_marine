// Dados de exemplo da tela RH · Pausas (SCRUM-77/78/79), dos quadros RH2-Pausas-*: terça 10/11/2026, 09:49:57.
// Hoje: Injetora 07:52–08:05 sem motivo (aviso 08:02) e 08:12–08:31 Manutenção › Molde (respondeu 08:23);
// Montagem 08:40–08:58 Falta de material › Placas da Injetora (respondeu 08:55) e 09:00–09:15 Café; Teste & Emb.
// 07:30–07:42 Troca de medida (operador), 08:20–08:44 Manutenção › Compressor / ar (respondeu 08:35) e o café desde
// 09:45. Soma: 43 + 18 + 12 + 13 = 1h26 em 5 paradas, 2 refeições, 4 avisos (1 sem resposta).
// Sem banco: a galeria, os testes das contas e o teste de integração (que grava o mesmo dia no PGlite).
import type { ResumoAgora, ResumoSetor } from "../consultas/agora";
import type { CategoriaRH, ConfigPausasRH, DadosPausasRH, DispensaRH, MotivoRH, PausaRH } from "../consultas/pausas-rh";
import { CATEGORIAS_DE_PAUSA, MOTIVOS_DE_PAUSA } from "../db/catalogo-pausas";
import type { SetorId } from "../dominio/tablets";

export const DIA_PAUSAS = "2026-11-10";
export const ONTEM_PAUSAS = "2026-11-09";
/** 09:49:57 em São Paulo. */
export const AGORA_PAUSAS = "2026-11-10T12:49:57.000Z";

let n = 0;
const idMotivo = () => `00000000-0000-4000-9100-${String(++n).padStart(12, "0")}`;

/** O catálogo do seed com ids estáveis (setor nulo = comum). */
export function categoriasDeExemplo(): CategoriaRH[] {
  n = 0;
  return CATEGORIAS_DE_PAUSA.map((c) => {
    const lista = MOTIVOS_DE_PAUSA[c.id] ?? {};
    const motivos: MotivoRH[] = [];
    for (const chave of ["inj", "mon", "tes", "comum"] as const) {
      (lista[chave] ?? []).forEach((nome, i) =>
        motivos.push({ id: idMotivo(), nome, setorId: chave === "comum" ? null : chave, ordem: i + 1 }),
      );
    }
    return {
      id: c.id,
      nome: c.nome,
      pergunta: c.pergunta,
      cor: c.cor,
      icone: c.icone,
      planejada: Boolean(c.planejada),
      ordem: c.ordem,
      motivos,
    };
  });
}

export function configDeExemplo(minutos: Partial<Record<SetorId, number>> = {}): ConfigPausasRH {
  return {
    categorias: categoriasDeExemplo(),
    minutos: { inj: 10, mon: 15, tes: 15, ...minutos },
    inicioJornada: { inj: "07:00", mon: "07:00", tes: "07:00" },
  };
}

/** `AAAA-MM-DD` + "08:12" → ISO (São Paulo). */
export const horaDoDia = (dia: string, hhmm: string) => new Date(`${dia}T${hhmm}:00-03:00`).toISOString();

export type PausaDeExemplo = {
  id: string;
  setorId: SetorId;
  dia: string;
  inicio: string;
  fim: string | null;
  origem: PausaRH["origem"];
  categoriaId: string | null;
  /** Nome do motivo no catálogo (`null` = sem motivo). */
  motivo: string | null;
  descricao?: string;
  aviso?: string;
  respondida?: string;
};

const pa = (id: string, setorId: SetorId, dia: string, ini: string, fim: string | null, origem: PausaRH["origem"], categoriaId: string | null, motivo: string | null, extra: Partial<PausaDeExemplo> = {}): PausaDeExemplo => ({
  id,
  setorId,
  dia,
  inicio: ini,
  fim,
  origem,
  categoriaId,
  motivo,
  ...extra,
});

const idPausa = (k: number) => `00000000-0000-4000-9200-${String(k).padStart(12, "0")}`;

/** Id da parada sem motivo da Injetora (07:52–08:05), a do `?classificar=` do protótipo. */
export const ID_SEM_MOTIVO_INJ = idPausa(1);
/** Id da parada Manutenção › Molde da Injetora (08:12–08:31). */
export const ID_MOLDE_INJ = idPausa(2);
/** Id do café em andamento do Teste & Emb. (desde 09:45). */
export const ID_CAFE_TES = idPausa(7);

/** As 7 pausas de hoje. */
export const PAUSAS_DE_HOJE: readonly PausaDeExemplo[] = [
  pa(idPausa(1), "inj", DIA_PAUSAS, "07:52", "08:05", "aviso_sem_resposta", null, null, { aviso: "08:02" }),
  pa(idPausa(2), "inj", DIA_PAUSAS, "08:12", "08:31", "aviso_respondido", "manutencao", "Molde", {
    aviso: "08:22",
    respondida: "08:23",
    descricao: "Molde de 3 m vazando água na saída",
  }),
  pa(idPausa(3), "mon", DIA_PAUSAS, "08:40", "08:58", "aviso_respondido", "falta_material", "Placas da Injetora", {
    aviso: "08:55",
    respondida: "08:55",
  }),
  pa(idPausa(4), "mon", DIA_PAUSAS, "09:00", "09:15", "operador", "refeicao", "Café"),
  pa(idPausa(5), "tes", DIA_PAUSAS, "07:30", "07:42", "operador", "troca_medida", "Troca de medida"),
  pa(idPausa(6), "tes", DIA_PAUSAS, "08:20", "08:44", "aviso_respondido", "manutencao", "Compressor / ar", {
    aviso: "08:35",
    respondida: "08:36",
  }),
  pa(ID_CAFE_TES, "tes", DIA_PAUSAS, "09:45", null, "operador", "refeicao", "Café"),
];

/** Ontem (segunda 09/11): Injetora troca de molde 7 min + almoço e café; Montagem 1 parada; Teste 1 parada + almoço. */
export const PAUSAS_DE_ONTEM: readonly PausaDeExemplo[] = [
  pa(idPausa(11), "inj", ONTEM_PAUSAS, "08:05", "08:12", "operador", "troca_medida", "Troca de molde"),
  pa(idPausa(12), "inj", ONTEM_PAUSAS, "11:00", "12:00", "operador", "refeicao", "Almoço"),
  pa(idPausa(13), "inj", ONTEM_PAUSAS, "15:00", "15:15", "operador", "refeicao", "Café"),
  pa(idPausa(14), "mon", ONTEM_PAUSAS, "10:10", "10:35", "aviso_respondido", "pessoas", "Reunião", {
    aviso: "10:25",
    respondida: "10:26",
  }),
  pa(idPausa(15), "tes", ONTEM_PAUSAS, "13:20", "13:58", "aviso_sem_resposta", null, null, { aviso: "13:35" }),
  pa(idPausa(16), "tes", ONTEM_PAUSAS, "11:00", "12:00", "operador", "refeicao", "Almoço"),
];

/** Dias anteriores do mês (03 a 06/11): o bastante para o período "Novembro". */
export const PAUSAS_DO_MES: readonly PausaDeExemplo[] = [
  pa(idPausa(21), "inj", "2026-11-03", "09:10", "10:05", "aviso_respondido", "manutencao", "Resistência / aquecimento", { aviso: "09:20", respondida: "09:21" }),
  pa(idPausa(22), "inj", "2026-11-03", "11:00", "12:00", "operador", "refeicao", "Almoço"),
  pa(idPausa(23), "mon", "2026-11-04", "14:00", "14:40", "operador", "falta_material", "Componentes"),
  pa(idPausa(24), "tes", "2026-11-04", "10:00", "10:22", "aviso_sem_resposta", null, null, { aviso: "10:15" }),
  pa(idPausa(25), "inj", "2026-11-05", "08:00", "08:31", "operador", "troca_medida", "Troca de molde"),
  pa(idPausa(26), "mon", "2026-11-05", "11:00", "12:00", "operador", "refeicao", "Almoço"),
  pa(idPausa(27), "tes", "2026-11-06", "15:00", "15:30", "aviso_respondido", "energia_ar_agua", "Falta de ar comprimido", { aviso: "15:15", respondida: "15:16" }),
  pa(idPausa(28), "inj", "2026-11-06", "13:00", "13:40", "operador", "manutencao", "Molde"),
];

/** Um "Não parou" hoje? Não: o protótipo não tem. Ontem, um na Montagem (conta em Avisos do mês). */
export const DISPENSAS_DE_EXEMPLO: readonly DispensaRH[] = [{ setorId: "mon", dia: ONTEM_PAUSAS }];

/** A pausa de exemplo como a tela lê (motivo resolvido no catálogo). */
export function paraPausaRH(p: PausaDeExemplo, categorias: readonly CategoriaRH[]): PausaRH {
  const cat = categorias.find((c) => c.id === p.categoriaId);
  const motivo = p.motivo
    ? cat?.motivos.find((m) => m.nome === p.motivo && (m.setorId === null || m.setorId === p.setorId))
    : undefined;
  return {
    id: p.id,
    setorId: p.setorId,
    dia: p.dia,
    inicio: horaDoDia(p.dia, p.inicio),
    fim: p.fim ? horaDoDia(p.dia, p.fim) : null,
    origem: p.origem,
    categoriaId: p.categoriaId,
    motivoId: motivo?.id ?? null,
    motivoTexto: p.motivo,
    planejada: Boolean(cat?.planejada),
    descricao: p.descricao ?? null,
    descricaoRh: null,
    avisoEm: p.aviso ? horaDoDia(p.dia, p.aviso) : null,
    respondidaEm: p.respondida ? horaDoDia(p.dia, p.respondida) : null,
    classificadaEm: null,
  };
}

// ---------------------------------------------------------------------------
// "Setores agora" e a leitura inteira (galeria e testes das contas)
// ---------------------------------------------------------------------------

const NOMES: Record<SetorId, string> = { inj: "Injetora", mon: "Montagem", tes: "Teste & Embalagem" };
const UNIDADES: Record<SetorId, string> = { inj: "boas", mon: "montadas", tes: "embaladas" };

/** Um setor do resumo de /api/agora (só o que "Setores agora" usa é realista). */
export function setorDoResumo(setorId: SetorId, extra: Partial<ResumoSetor> = {}): ResumoSetor {
  return {
    setorId,
    nome: NOMES[setorId],
    unidade: UNIDADES[setorId],
    valor: 76,
    meta: 270,
    pct: 28,
    pctBarra: 28,
    faltam: 194,
    acima: null,
    ritmo: null,
    previsao: "—",
    situacao: "rodando",
    pausaCategoria: null,
    paradoDesde: null,
    parada: null,
    versao: 1,
    porMedida: [],
    primeiroEm: horaDoDia(DIA_PAUSAS, "07:02"),
    ultimoEm: null,
    ...extra,
  };
}

/** Injetora (última placa 09:48) e Montagem (último pulso 09:47) rodando; Teste & Emb. no café desde 09:45. */
export function resumoDeExemplo(): ResumoAgora {
  return {
    dia: DIA_PAUSAS,
    atualizadoEm: AGORA_PAUSAS,
    versao: `${DIA_PAUSAS}:1.1.1`,
    setores: [
      setorDoResumo("inj", { ultimoEm: horaDoDia(DIA_PAUSAS, "09:48") }),
      setorDoResumo("mon", { ultimoEm: horaDoDia(DIA_PAUSAS, "09:47") }),
      setorDoResumo("tes", {
        situacao: "pausado",
        pausaCategoria: "Refeição",
        parada: { tipo: "pausado", id: ID_CAFE_TES, categoria: "Refeição", motivo: "Café", desde: horaDoDia(DIA_PAUSAS, "09:45"), planejada: true },
        ultimoEm: horaDoDia(DIA_PAUSAS, "09:44"),
      }),
    ],
  };
}

/** A leitura da tela com o dia do protótipo (ou outras pausas). */
export function dadosPausasDeExemplo(
  pausas: readonly PausaDeExemplo[] = [...PAUSAS_DO_MES, ...PAUSAS_DE_ONTEM, ...PAUSAS_DE_HOJE],
  extra: Partial<DadosPausasRH> = {},
): DadosPausasRH {
  const config = extra.config ?? configDeExemplo();
  return {
    pausas: pausas.map((p) => paraPausaRH(p, config.categorias)),
    dispensas: [...DISPENSAS_DE_EXEMPLO],
    dia: DIA_PAUSAS,
    ontem: ONTEM_PAUSAS,
    inicioMes: "2026-11-01",
    primeiroDiaDoMes: "2026-11-03",
    atualizadoEm: AGORA_PAUSAS,
    config,
    resumo: resumoDeExemplo(),
    ...extra,
  };
}
