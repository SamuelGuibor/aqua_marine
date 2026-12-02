// Textos e contas das telas da Montagem (SCRUM-54) e do painel de Mesas (SCRUM-53, SCRUM-55). Puras: sem React,
// sem banco, sem relógio próprio (o "agora" chega por argumento). As contas de produção vêm de lib/dominio.
import type { EstadoDoSetor, MesaDoSetor } from "@/lib/consultas/setor";
import { bateMeta, faltam, pctMeta, ritmo } from "@/lib/dominio/metas";
import { mesaAtiva, porOperadora } from "@/lib/dominio/montagem";
import type { ErroMontagem } from "@/lib/validacao/montagem";

/** `["5"] → "5"`, `[5, 6] → "5 e 6"`, `[5, 6, 7] → "5, 6 e 7"`. */
export function juntar(itens: readonly (string | number)[]): string {
  const t = itens.map(String);
  if (t.length <= 1) return t[0] ?? "";
  return `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}`;
}

/** `[3] → "Mesa 3"`, `[2, 1] → "Mesas 1 e 2"`, `[] → "sem mesa"`. */
export function textoDeMesas(numeros: readonly number[]): string {
  if (numeros.length === 0) return "sem mesa";
  const ordem = numeros.toSorted((a, b) => a - b);
  return `${ordem.length === 1 ? "Mesa" : "Mesas"} ${juntar(ordem)}`;
}

/** O que falta na mesa para ela contar; `null` = mesa ativa. */
export type FaltaDaMesa = "operadora" | "tamanho" | "operadora e tamanho";

type ConfigDaMesa = Pick<MesaDoSetor, "numero" | "operadoraId" | "medidaId">;

export function faltaDaMesa(m: Pick<MesaDoSetor, "operadoraId" | "medidaId">): FaltaDaMesa | null {
  if (m.operadoraId === null && m.medidaId === null) return "operadora e tamanho";
  if (m.operadoraId === null) return "operadora";
  if (m.medidaId === null) return "tamanho";
  return null;
}

/** Mesas sem operadora ou sem tamanho, por número. */
export function mesasPendentes(mesas: readonly ConfigDaMesa[]): { numero: number; falta: FaltaDaMesa }[] {
  return mesas
    .flatMap((m) => {
      const falta = faltaDaMesa(m);
      return falta ? [{ numero: m.numero, falta }] : [];
    })
    .toSorted((a, b) => a.numero - b.numero);
}

/** "Mesas 5 e 6 sem operadora e tamanho", um trecho por tipo de falta, na ordem da primeira mesa de cada. */
function trechosDeFalta(pendentes: readonly { numero: number; falta: FaltaDaMesa }[]): string[] {
  const grupos = new Map<FaltaDaMesa, number[]>();
  for (const p of pendentes) grupos.set(p.falta, [...(grupos.get(p.falta) ?? []), p.numero]);
  return [...grupos].map(([falta, numeros]) => `${textoDeMesas(numeros)} sem ${falta}`);
}

/**
 * Alerta do painel de Mesas (SCRUM-53 CA4): `Mesas 5 e 6 sem operadora e tamanho: os apertos delas não contam até
 * configurar.`; `null` sem mesa pendente.
 */
export function textoDoAlerta(mesas: readonly ConfigDaMesa[]): string | null {
  const pendentes = mesasPendentes(mesas);
  if (pendentes.length === 0) return null;
  const delas = pendentes.length === 1 ? "dela" : "delas";
  return `${juntar(trechosDeFalta(pendentes))}: os apertos ${delas} não contam até configurar.`;
}

/**
 * Pílula do rodapé da Montagem (SCRUM-54 CA5): `Mesas 5 e 6 sem operadora · configurar`. Falta de operadora
 * (com ou sem tamanho) diz "sem operadora", como no card; só o tamanho faltando diz "sem tamanho".
 */
export function textoDaPilula(mesas: readonly ConfigDaMesa[]): string | null {
  const pendentes = mesasPendentes(mesas);
  if (pendentes.length === 0) return null;
  const semOperadora = pendentes.filter((p) => p.falta !== "tamanho").map((p) => p.numero);
  const soTamanho = pendentes.filter((p) => p.falta === "tamanho").map((p) => p.numero);
  const trechos = [
    semOperadora.length ? `${textoDeMesas(semOperadora)} sem operadora` : null,
    soTamanho.length ? `${textoDeMesas(soTamanho)} sem tamanho` : null,
  ].filter((t): t is string => t !== null);
  return `${juntar(trechos)} · configurar`;
}

type TempoDoDia = Pick<EstadoDoSetor, "totais" | "atualizadoEm" | "jornada">;

/**
 * Minutos do dia para o ritmo (o do setor e o de cada operadora usam as mesmas horas): do primeiro registro de hoje
 * até agora (ou até o fechamento do dia). Sem registro = 0. Pausas e refeição não são descontadas: o estado do
 * setor não traz a soma delas.
 */
export function minutosDoDia(e: TempoDoDia, agora?: string): number {
  const inicio = e.totais.primeiroEm;
  if (!inicio) return 0;
  const fim = e.jornada?.fechadaEm ?? agora ?? e.atualizadoEm;
  return Math.max(0, (Date.parse(fim) - Date.parse(inicio)) / 60_000);
}

/** Uma mesa dentro da raia (sempre ativa: tem operadora e medida). */
export type MesaDaRaia = {
  id: string;
  numero: number;
  medidaId: number;
  /** Comprimento da medida (`3` → "3 m"); `null` se a medida saiu do cadastro. */
  metros: number | null;
  /** Placas de hoje nesta mesa com a operadora atual. */
  quantidade: number;
  /** Último toque de hoje na mesa (ISO) ou `null`. */
  ultimoEm: string | null;
  temBotao: boolean;
};

export type RaiaDaOperadora = {
  operadoraId: string;
  nome: string;
  mesas: MesaDaRaia[];
  /** Placas dela hoje (todas as mesas em que esteve). */
  total: number;
  /** % do total do dia, inteiro; 0 com o dia zerado. */
  pctDoDia: number;
  /** Placas por hora nas horas do setor; `null` sem tempo. */
  ritmo: number | null;
};

/**
 * Raias da Montagem (SCRUM-54): uma por operadora que tem pelo menos uma mesa ativa, na ordem da primeira mesa
 * dela (fixa, não depende da produção). O total, o % do dia e o ritmo saem de `v_montagem_dia` (`producaoMontagem`): o que foi
 * contado fica com a operadora da época, mesmo depois de trocar a mesa (CA4).
 */
export function raiasDaMontagem(e: EstadoDoSetor, agora?: string): RaiaDaOperadora[] {
  const minutos = minutosDoDia(e, agora);
  const totais = new Map(porOperadora(e.producaoMontagem ?? [], minutos).map((t) => [t.operadoraId, t]));
  const metros = new Map(e.config.medidas.map((m) => [m.id, m.comprimentoM]));
  const nomes = new Map((e.operadoras ?? []).map((o) => [o.id, o.nome]));

  const porId = new Map<string, RaiaDaOperadora>();
  for (const m of (e.mesas ?? []).toSorted((a, b) => a.numero - b.numero)) {
    if (!mesaAtiva(m)) continue;
    const id = m.operadoraId!;
    let raia = porId.get(id);
    if (!raia) {
      const t = totais.get(id);
      raia = {
        operadoraId: id,
        nome: nomes.get(id) ?? m.operadoraNome ?? "—",
        mesas: [],
        total: t?.total ?? 0,
        pctDoDia: t?.pctDoDia ?? 0,
        ritmo: t?.ritmo ?? ritmo(0, minutos),
      };
      porId.set(id, raia);
    }
    raia.mesas.push({
      id: m.id,
      numero: m.numero,
      medidaId: m.medidaId!,
      metros: metros.get(m.medidaId!) ?? null,
      quantidade: m.quantidadeOperadora,
      ultimoEm: m.ultimoEm,
      temBotao: m.temBotao,
    });
  }
  // Ordem fixa: a da primeira mesa de cada operadora (o laço acima já anda por número de mesa). Produzir mais não
  // muda o lugar da raia, para ela não pular de posição enquanto a operadora toca o botão.
  return [...porId.values()];
}

export type ResumoDoDia = {
  total: number;
  meta: number;
  /** % da meta sem trava (o anel trava; o texto não). */
  pct: number | null;
  /** `null` quando a meta foi batida. */
  faltam: number | null;
  ritmo: number | null;
  /** `HH:MM`, `batida` ou `—`. */
  bateMeta: string;
  /** Último toque de hoje em qualquer mesa (ISO); o `−1` não mexe. */
  ultimoPulso: string | null;
  /** Σ placas × área da medida de cada placa (m²). */
  areaM2: number;
};

/** Painel "Hoje" (SCRUM-54): total contra a meta, ritmo, previsão, último pulso e área. */
export function resumoDoDia(e: EstadoDoSetor, agora?: string): ResumoDoDia {
  const total = e.totais.valor;
  const meta = e.config.meta;
  const f = faltam(total, meta);
  const falta = "faltam" in f ? f.faltam : 0;
  const ritmoDoDia = ritmo(total, minutosDoDia(e, agora));
  const area = new Map(e.config.medidas.map((m) => [m.id, m.areaM2]));
  const pulsos = (e.mesas ?? []).map((m) => m.ultimoEm).filter((t): t is string => t !== null);
  return {
    total,
    meta,
    pct: pctMeta(total, meta),
    faltam: "faltam" in f ? f.faltam : null,
    ritmo: ritmoDoDia,
    bateMeta: bateMeta(new Date(agora ?? e.atualizadoEm), falta, ritmoDoDia),
    ultimoPulso: pulsos.length ? pulsos.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b)) : null,
    areaM2: (e.producaoMontagem ?? []).reduce((s, l) => s + l.placas * (area.get(l.medidaId) ?? 0), 0),
  };
}

/** Erro de uma escrita do painel de Mesas, como a tela recebe. */
export type ErroDaAcao = ErroMontagem | "sem_conexao" | "recusado";

export type ResultadoAcao = { ok: true } | { ok: false; erro: ErroDaAcao };

/** Texto curto do erro, embaixo do campo ou na faixa do painel. */
export function textoDoErro(erro: ErroDaAcao): string {
  switch (erro) {
    case "nome_repetido":
      return "Já existe uma operadora com este nome";
    case "mesa_sem_configuracao":
      return "A mesa está sem operadora ou tamanho: configure antes de corrigir.";
    case "nao_encontrado":
      return "Não salvou: a mesa ou a operadora não existe mais.";
    case "dado_invalido":
      return "Não salvou: confira os dados.";
    case "sem_conexao":
      return "Sem conexão: a mudança não foi salva.";
    default:
      return "Não salvou: este aparelho não pode mudar a Montagem.";
  }
}
