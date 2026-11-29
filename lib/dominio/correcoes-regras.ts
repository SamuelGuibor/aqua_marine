// Regras puras da correção de um registro (SCRUM-73): o pedido e a diferença contra os totais atuais. Sem banco,
// sem `next/*`: o formulário usa a mesma conta para o resumo "antes → depois" e a porta de escrita
// (lib/dominio/correcoes.ts) grava as linhas que ela devolve.
import type { Origem } from "../auditoria/registrar-acao";
import { TIPOS_PERDA_INJ, type TipoPerdaInj } from "./desempenho";
import type { TipoRegistro } from "./producao";
import type { SetorId } from "./tablets";

// ---------------------------------------------------------------------------
// Pedido
// ---------------------------------------------------------------------------

export type TotaisCorrigidos = {
  inj?: { medidaId: number; boas: number; vazios: number; perdas: Record<TipoPerdaInj, number> }[];
  mon?: { medidaId: number; operadoraId: string | null; placas: number }[];
  /** `pacotes`/`placasPorPacote` nulos = não mexer nos pacotes da medida (só nos defeitos). */
  tes?: { medidaId: number; pacotes: number | null; placasPorPacote: number | null; caninho: number; cabecote: number }[];
  /** Montagem sem divisão por operadora: `jornada.operadoras_informadas`. */
  operadoras?: number | null;
};

export type PedidoCorrecao = {
  /** Gerado no aparelho a cada "Salvar": é o id do `correcao_registro` (o mesmo id duas vezes grava uma vez só). */
  id: string;
  setorId: SetorId;
  dia: string;
  motivo: string;
  /** `HH:MM`; os dois em branco = sem horário. */
  inicio: string | null;
  termino: string | null;
  totais: TotaisCorrigidos;
};

export type ContextoCorrecao = { usuarioId: string; agora: Date; hoje: string; origem?: Origem };

export type ErroCorrecao = "motivo_vazio" | "dia_invalido" | "horario_invalido" | "sem_mudanca" | "sem_saldo" | "nao_encontrado";

export type ResultadoCorrecao =
  | { ok: true; tipo: "correcao" | "lancamento"; repetido: boolean; mexeuEmPacotes: boolean; invalidar: string[] }
  | { ok: false; erro: ErroCorrecao };

/** O "antes → depois" gravado na correção: `{ "3 m · boas": 248, inicio: "07:09" }`. */
export type Campos = Record<string, number | string | null>;

/** Uma linha nova (diferença) a gravar. */
export type LinhaCompensatoria = {
  tipo: TipoRegistro;
  medidaId: number;
  operadoraId: string | null;
  quantidade: number;
  placas: number;
  ciclos: number;
  /** "3 m · boas" (para o antes → depois). */
  campo: string;
};

/** Total atual de um tipo no dia (soma de todas as naturezas). */
export type TotalAtual = { tipo: TipoRegistro; medidaId: number; operadoraId: string | null; quantidade: number; placas: number };

const ROTULO_INJ: Record<TipoPerdaInj, string> = {
  inj_perda_can_total: "caninho total",
  inj_perda_cab_meio: "cabeçote meio",
  inj_perda_cab_total: "cabeçote total",
  inj_perda_can_meio: "caninho meio",
};

// ---------------------------------------------------------------------------
// Regra pura: a diferença
// ---------------------------------------------------------------------------

/**
 * As linhas compensatórias que levam os totais atuais aos pedidos. Pura (o teste confere sem banco).
 * `nomeDaMedida(id)` = "3 m"; `nomeDaOperadora(id)` = "Maiara".
 */
export function diferencas(
  setor: SetorId,
  atuais: readonly TotalAtual[],
  pedidos: TotaisCorrigidos,
  nomeDaMedida: (id: number) => string,
  nomeDaOperadora: (id: string | null) => string = () => "",
): { linhas: LinhaCompensatoria[]; antes: Campos; depois: Campos } {
  const linhas: LinhaCompensatoria[] = [];
  const antes: Campos = {};
  const depois: Campos = {};
  const soma = (tipos: readonly TipoRegistro[], medidaId: number, campo: "quantidade" | "placas", operadoraId?: string | null) =>
    atuais
      .filter((a) => tipos.includes(a.tipo) && a.medidaId === medidaId && (operadoraId === undefined || a.operadoraId === operadoraId))
      .reduce((s, a) => s + a[campo], 0);
  const anotar = (campo: string, de: number, para: number) => {
    if (de === para) return false;
    antes[campo] = de;
    depois[campo] = para;
    return true;
  };

  if (setor === "inj") {
    for (const p of pedidos.inj ?? []) {
      const m = nomeDaMedida(p.medidaId);
      const boas = soma(["inj_boa2", "inj_boa1"], p.medidaId, "quantidade");
      if (anotar(`${m} · boas`, boas, p.boas)) {
        const d = p.boas - boas;
        // Boa corrigida entra como "+ Placa" de 2 ciclos (o toque normal da Injetora).
        linhas.push({ tipo: "inj_boa2", medidaId: p.medidaId, operadoraId: null, quantidade: d, placas: d, ciclos: 2 * d, campo: `${m} · boas` });
      }
      const vazios = soma(["inj_vazio"], p.medidaId, "quantidade");
      if (anotar(`${m} · cabeça vazia`, vazios, p.vazios)) {
        const d = p.vazios - vazios;
        linhas.push({ tipo: "inj_vazio", medidaId: p.medidaId, operadoraId: null, quantidade: d, placas: 0, ciclos: d, campo: `${m} · cabeça vazia` });
      }
      for (const t of TIPOS_PERDA_INJ) {
        const atual = soma([t], p.medidaId, "quantidade");
        const novo = p.perdas[t] ?? 0;
        if (anotar(`${m} · ${ROTULO_INJ[t]}`, atual, novo)) {
          const d = novo - atual;
          linhas.push({ tipo: t, medidaId: p.medidaId, operadoraId: null, quantidade: d, placas: 0, ciclos: d, campo: `${m} · ${ROTULO_INJ[t]}` });
        }
      }
    }
  } else if (setor === "mon") {
    for (const p of pedidos.mon ?? []) {
      const m = nomeDaMedida(p.medidaId);
      const quem = p.operadoraId ? `${nomeDaOperadora(p.operadoraId)} · ` : "";
      const atual = soma(["mon_placa"], p.medidaId, "placas", p.operadoraId);
      const campo = `${quem}${m} · montadas`;
      if (anotar(campo, atual, p.placas)) {
        const d = p.placas - atual;
        linhas.push({ tipo: "mon_placa", medidaId: p.medidaId, operadoraId: p.operadoraId, quantidade: d, placas: d, ciclos: 0, campo });
      }
    }
  } else {
    for (const p of pedidos.tes ?? []) {
      const m = nomeDaMedida(p.medidaId);
      if (p.pacotes !== null && p.placasPorPacote !== null) {
        const pac = soma(["tes_pacote"], p.medidaId, "quantidade");
        const plac = soma(["tes_pacote"], p.medidaId, "placas");
        const novasPlacas = p.pacotes * p.placasPorPacote;
        const mudouPac = anotar(`${m} · pacotes`, pac, p.pacotes);
        const mudouPlacas = anotar(`${m} · embaladas`, plac, novasPlacas);
        if (mudouPac || mudouPlacas) {
          const dPac = p.pacotes - pac;
          // Mesmo tamanho de pacote: uma linha com a diferença. Tamanho mudou: tira o que havia e põe o novo
          // (a coluna `quantidade` não aceita 0).
          const mesmoTamanho = dPac !== 0 && (pac === 0 || plac === pac * p.placasPorPacote);
          if (mesmoTamanho) {
            linhas.push({ tipo: "tes_pacote", medidaId: p.medidaId, operadoraId: null, quantidade: dPac, placas: novasPlacas - plac, ciclos: 0, campo: `${m} · pacotes` });
          } else {
            if (pac !== 0) linhas.push({ tipo: "tes_pacote", medidaId: p.medidaId, operadoraId: null, quantidade: -pac, placas: -plac, ciclos: 0, campo: `${m} · pacotes` });
            if (p.pacotes !== 0) linhas.push({ tipo: "tes_pacote", medidaId: p.medidaId, operadoraId: null, quantidade: p.pacotes, placas: novasPlacas, ciclos: 0, campo: `${m} · pacotes` });
          }
        }
      }
      for (const [tipo, novo, nome] of [
        ["tes_defeito_caninho", p.caninho, "caninho"],
        ["tes_defeito_cabecote", p.cabecote, "cabeçote"],
      ] as const) {
        const atual = soma([tipo], p.medidaId, "quantidade");
        if (anotar(`${m} · ${nome}`, atual, novo)) {
          linhas.push({ tipo, medidaId: p.medidaId, operadoraId: null, quantidade: novo - atual, placas: 0, ciclos: 0, campo: `${m} · ${nome}` });
        }
      }
    }
  }
  return { linhas, antes, depois };
}

export const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** `HH:MM` do dia em São Paulo (a fábrica não tem horário de verão desde 2019). */
export const instanteDoDia = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`);

