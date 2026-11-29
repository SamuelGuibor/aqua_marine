"use client";

import { useState } from "react";

import type { EstadoDoSetor } from "@/lib/consultas/setor";
import { aplicarPendentes } from "@/lib/tablet/otimista";
import type { ItemFila } from "@/lib/validacao/sync";

import type { ResultadoAcao } from "./montagem";
import { type AcoesMesas, type ExemploMesas, VistaMesas } from "./VistaMesas";
import { type ExemploMontagem, VistaMontagem } from "./VistaMontagem";

// Montagem e Mesas na galeria (SCRUM-53, 54, 55): a vista com as ações ligadas a um estado local, sem servidor.
// +1, −1 e Fechar dia passam pela mesma conta otimista do tablet (lib/tablet/otimista); trocar operadora ou
// tamanho, criar e corrigir mudam o estado de exemplo. A gaveta e a caixa do lápis abrem pelo exemplo.

let seq = 0;
function item(tipo: ItemFila["tipo"], dados: ItemFila["dados"], em?: string): ItemFila {
  seq += 1;
  return {
    id: `00000000-0000-4000-b000-${String(seq).padStart(12, "0")}`,
    seq,
    setor: "mon",
    ocorridoEm: em ?? new Date().toISOString(),
    tipo,
    dados,
  } as ItemFila;
}

const aplicar = (e: EstadoDoSetor, i: ItemFila) => aplicarPendentes(e, [{ item: i, versaoAplicada: null }]);

/** Próxima versão (a vista usa a troca de versão para soltar a escolha da seleção). */
function versaoNova(e: EstadoDoSetor): string {
  const [dia, v] = e.versao.split(":");
  return `${dia}:${Number(v) + 1}`;
}

export function GaleriaMontagem(exemplo: ExemploMontagem) {
  const [estado, setEstado] = useState(exemplo.estado);
  return (
    <VistaMontagem
      {...exemplo}
      estado={estado}
      aoTocar={(mesa, delta) =>
        setEstado((e) =>
          aplicar(
            e,
            item("registro", {
              registroId: crypto.randomUUID(),
              tipoRegistro: "mon_placa",
              quantidade: delta,
              natureza: delta > 0 ? "toque" : "ajuste",
              medidaId: mesa.medidaId,
              mesaId: mesa.id,
            }),
          ),
        )
      }
      aoFecharDia={(confirmouZero) =>
        setEstado((e) => aplicar(e, item("jornada.fechar", { dia: e.dia, confirmouZero })))
      }
      enviarPausa={(novo) => setEstado((e) => aplicar(e, item(novo.tipo, novo.dados, e.atualizadoEm)))}
    />
  );
}

const OK: ResultadoAcao = { ok: true };

export function GaleriaMesas({
  estado: inicial,
  somenteLeitura,
  semConexao,
  operadorasAberta,
  mesaEmCorrecao,
  removendoOperadoraInicial,
  novaOperadoraInicial,
}: ExemploMesas) {
  const [estado, setEstado] = useState(inicial);
  const [gaveta, setGaveta] = useState(Boolean(operadorasAberta));
  const [correcao, setCorrecao] = useState<number | null>(mesaEmCorrecao ?? null);

  /** Aplica a mudança no estado local, sobe a versão e recalcula as mesas de cada operadora. */
  function mudar(f: (e: EstadoDoSetor) => void): Promise<ResultadoAcao> {
    setEstado((atual) => {
      if (!atual) return atual;
      const e = structuredClone(atual);
      f(e);
      e.versao = versaoNova(e);
      const mesas = e.mesas ?? [];
      for (const m of mesas) m.operadoraNome = e.operadoras?.find((o) => o.id === m.operadoraId)?.nome ?? null;
      e.operadoras = (e.operadoras ?? []).map((o) => ({
        ...o,
        mesas: mesas.filter((m) => m.operadoraId === o.id).map((m) => m.numero),
      }));
      return e;
    });
    return Promise.resolve(OK);
  }

  const acoes: AcoesMesas = {
    trocarOperadora: (mesaId, operadoraId) =>
      mudar((e) => {
        const m = e.mesas?.find((x) => x.id === mesaId);
        if (m) {
          m.operadoraId = operadoraId;
          m.quantidadeOperadora = 0;
        }
      }),
    trocarMedida: (mesaId, medidaId) =>
      mudar((e) => {
        const m = e.mesas?.find((x) => x.id === mesaId);
        if (m) m.medidaId = medidaId;
      }),
    tirarUma: (mesa) =>
      setEstado((e) =>
        e && mesa.medidaId !== null
          ? aplicar(
              e,
              item("registro", {
                registroId: crypto.randomUUID(),
                tipoRegistro: "mon_placa",
                quantidade: -1,
                natureza: "ajuste",
                medidaId: mesa.medidaId,
                mesaId: mesa.id,
              }),
            )
          : e,
      ),
    corrigir: (mesaId, quantidade) =>
      mudar((e) => {
        const m = e.mesas?.find((x) => x.id === mesaId);
        if (!m) return;
        const diferenca = quantidade - m.quantidade;
        m.quantidade = quantidade;
        m.quantidadeOperadora += diferenca;
        e.totais.valor += diferenca;
      }),
    adicionarMesa: () =>
      mudar((e) => {
        const mesas = e.mesas ?? [];
        const numero = mesas.reduce((n, m) => Math.max(n, m.numero), 0) + 1;
        mesas.push({
          id: crypto.randomUUID(),
          numero,
          operadoraId: null,
          operadoraNome: null,
          medidaId: null,
          quantidade: 0,
          quantidadeOperadora: 0,
          ultimoEm: null,
          temBotao: false,
          botaoPorta: null,
        });
        e.mesas = mesas;
      }),
    criarOperadora: (nome) => {
      const repetido = estado?.operadoras?.some((o) => o.nome.toLocaleLowerCase("pt-BR") === nome.toLocaleLowerCase("pt-BR"));
      if (repetido) return Promise.resolve({ ok: false, erro: "nome_repetido" });
      return mudar((e) => {
        e.operadoras = [...(e.operadoras ?? []), { id: crypto.randomUUID(), nome, mesas: [] }].toSorted((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR"),
        );
      });
    },
    removerOperadora: (operadoraId) =>
      mudar((e) => {
        e.operadoras = (e.operadoras ?? []).filter((o) => o.id !== operadoraId);
        for (const m of e.mesas ?? []) {
          if (m.operadoraId === operadoraId) {
            m.operadoraId = null;
            m.quantidadeOperadora = 0;
          }
        }
      }),
  };

  return (
    <VistaMesas
      estado={estado}
      somenteLeitura={somenteLeitura}
      semConexao={semConexao}
      acoes={acoes}
      operadorasAberta={gaveta}
      aoAbrirOperadoras={() => setGaveta(true)}
      aoFecharOperadoras={() => setGaveta(false)}
      mesaEmCorrecao={correcao}
      aoAbrirCorrecao={setCorrecao}
      aoFecharCorrecao={() => setCorrecao(null)}
      removendoOperadoraInicial={removendoOperadoraInicial}
      novaOperadoraInicial={novaOperadoraInicial}
    />
  );
}
