// Pausa no tablet (SCRUM-60 e SCRUM-61): o que o aparelho mostra a partir do estado lido (com as operações
// pendentes já aplicadas) e do relógio do servidor. Puro: sem React, rede nem relógio.
// O aviso abre no aparelho: `detectarParada` roda aqui com a última atividade e o limite que o servidor mandou,
// e o último toque feito neste aparelho entra na conta antes de a leitura seguinte trazê-lo.
import type { EstadoDoSetor, CategoriaDePausa } from "../consultas/setor";
import { detectarParada, textoDaPausa } from "../dominio/pausas";
import type { SetorId } from "../dominio/tablets";
import { diaDe } from "../dominio/tempo";

export type PausaNoAparelho =
  | { tipo: "fechado" }
  | { tipo: "sem_producao" }
  | { tipo: "rodando"; avisoEm: number }
  | { tipo: "pausado"; id: string | null; texto: string; desde: string }
  | { tipo: "parado_sem_motivo"; desde: string; avisoEm: string; minutosLimite: number };

const ms = (v: string | null | undefined) => (v ? Date.parse(v) : null);
const maior = (...v: (number | null)[]) =>
  v.reduce<number | null>((m, x) => (x !== null && (m === null || x > m) ? x : m), null);

/**
 * A situação no aparelho agora (`agoraMs` = relógio do servidor). `toqueLocalMs`: último toque deste aparelho
 * (o miolo avisa a cada +1), que encerra a pausa e reinicia a contagem já na hora.
 */
export function pausaNoAparelho(e: EstadoDoSetor, agoraMs: number, toqueLocalMs: number | null = null): PausaNoAparelho {
  if (e.situacao === "fechado" || e.jornada?.fechadaEm) return { tipo: "fechado" };
  const p = e.parada;
  if (p?.tipo === "pausado" && !(toqueLocalMs !== null && toqueLocalMs >= Date.parse(p.desde))) {
    return { tipo: "pausado", id: p.id ?? null, texto: textoDaPausa(p), desde: p.desde };
  }
  const ultimoToque = maior(ms(e.atividade.ultimoRegistroEm), toqueLocalMs);
  const r = detectarParada({
    agora: new Date(agoraMs),
    fechado: false,
    ultimoRegistroEm: ultimoToque === null ? null : new Date(ultimoToque),
    pausaAberta: null,
    // A última atividade do servidor já é o maior entre toque, fim de pausa e "Não parou".
    fimUltimaPausa: e.atividade.ultimaAtividadeEm ? new Date(e.atividade.ultimaAtividadeEm) : null,
    ultimaDispensa: null,
    minutosLimite: e.atividade.minutosLimite,
  });
  // Depois das 19h (ou com o dia fechado, acima) o aviso não abre mais: o turno acabou.
  if (r.tipo === "parado_sem_motivo" && agoraMs >= fimDosAvisos(agoraMs)) return { tipo: "rodando", avisoEm: r.avisoEm.getTime() };
  if (r.tipo === "parado_sem_motivo") {
    return {
      tipo: "parado_sem_motivo",
      desde: r.desde.toISOString(),
      avisoEm: r.avisoEm.toISOString(),
      minutosLimite: r.minutosLimite,
    };
  }
  if (r.tipo === "rodando") return { tipo: "rodando", avisoEm: r.avisoEm.getTime() };
  return { tipo: "sem_producao" };
}

/** Hora (no fuso da fábrica) a partir da qual o aviso de parada não aparece mais. */
export const HORA_FIM_DOS_AVISOS = "19:00";

/** Instante das 19h do dia de `agoraMs` (America/Sao_Paulo, sem horário de verão). */
export function fimDosAvisos(agoraMs: number): number {
  return Date.parse(`${diaDe(new Date(agoraMs))}T${HORA_FIM_DOS_AVISOS}:00-03:00`);
}

/** Minutos inteiros desde `desde` (nunca negativo). */
export const minutosDesde = (desde: string, agoraMs: number) =>
  Math.max(0, Math.floor((agoraMs - Date.parse(desde)) / 60_000));

/** "A Injetora", "A Montagem", "O Teste & Embalagem", e o adjetivo concordando. */
export const NOME_DO_SETOR: Readonly<Record<SetorId, { com: string; artigo: "a" | "o"; parado: string }>> = {
  inj: { com: "A Injetora", artigo: "a", parado: "parada" },
  mon: { com: "A Montagem", artigo: "a", parado: "parada" },
  tes: { com: "O Teste & Embalagem", artigo: "o", parado: "parado" },
};

/** Placeholder da descrição, por setor (quadros `Tela-*-Pausa`). */
export const EXEMPLO_DE_DESCRICAO: Readonly<Record<SetorId, string>> = {
  inj: "Ex.: molde de 3 m vazando água na saída",
  mon: "Ex.: esperando placas de 3 m da Injetora",
  tes: "Ex.: pressão do compressor caindo no teste",
};

export const tituloDoAviso = (setor: SetorId, modo: "auto" | "manual", minutos: number) => {
  const n = NOME_DO_SETOR[setor];
  return modo === "auto" ? `${n.com} está ${n.parado} há ${minutos} min` : `Pausar ${n.artigo}${n.com.slice(1)}`;
};

export const subtituloDoAviso = (modo: "auto" | "manual", hora: string, minutosLimite: number) =>
  modo === "auto"
    ? `Nada registrado desde ${hora} (o aviso vem depois de ${minutosLimite} min sem contar). Diga o motivo para o RH.`
    : `A pausa começa agora, às ${hora}. Escolha o motivo.`;

export type Escolha = { categoriaId: string | null; motivoId: string | null; descricao: string };

export const ESCOLHA_VAZIA: Escolha = { categoriaId: null, motivoId: null, descricao: "" };

/** Em "Outro" (SCRUM-101) a descrição é obrigatória: sem ela a pausa não diz nada. */
export const descricaoObrigatoria = (categoriaId: string | null) => categoriaId === "outro";

/** A escolha está completa: categoria, motivo quando a categoria tem lista e descrição quando é "Outro". */
export function escolhaCompleta(categorias: readonly CategoriaDePausa[], e: Escolha): boolean {
  const c = categorias.find((x) => x.id === e.categoriaId);
  if (!c) return false;
  if (descricaoObrigatoria(c.id) && !e.descricao.trim()) return false;
  return c.motivos.length === 0 || c.motivos.some((m) => m.id === e.motivoId);
}

/** O resumo do rodapé: "Escolha por que parou" → "Falta escolher: qual manutenção" → "Vai registrar: …". */
export function resumoDaEscolha(categorias: readonly CategoriaDePausa[], e: Escolha): string {
  const c = categorias.find((x) => x.id === e.categoriaId);
  if (!c) return "Escolha por que parou";
  const m = c.motivos.find((x) => x.id === e.motivoId);
  if (c.motivos.length > 0 && !m) {
    const pergunta = (c.pergunta ?? "o motivo").replace(/\?$/, "").toLocaleLowerCase("pt-BR");
    return `Falta escolher: ${pergunta}`;
  }
  if (descricaoObrigatoria(c.id) && !e.descricao.trim()) return "Falta escrever o que aconteceu";
  return `Vai registrar: ${m ? `${c.nome} › ${m.nome}` : c.nome}`;
}
