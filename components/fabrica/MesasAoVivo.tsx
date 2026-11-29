"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

import type { ErroDaAcao, ResultadoAcao } from "@/components/vistas/montagem";
import { type AcoesMesas, VistaMesas } from "@/components/vistas/VistaMesas";
import { useSobreposicaoNaUrl } from "@/hooks/useParametroUrl";
import { novoId, textoDaRejeicao, useSetorAoVivo } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";
import type { AcaoMontagem, ErroMontagem } from "@/lib/validacao/montagem";

// Painel de Mesas ao vivo (SCRUM-53, SCRUM-55): estado do setor a cada 2 s com a aba visível; o −1 vai pelo sync
// (otimista, como o da Montagem); operadora, tamanho, nova mesa, correção e operadoras vão por
// POST /api/tablet/montagem, que exige conexão: cada clique leva um id novo e, depois do `ok`, a tela lê de novo.
// A gaveta fica em `?operadoras=1` e a caixa do lápis em `?mesa=<n>`: o "voltar" do aparelho fecha.
// Precisa de <Suspense> em volta (lê a URL).

type SemId<T> = T extends unknown ? Omit<T, "id"> : never;

const ERROS: readonly ErroMontagem[] = ["nome_repetido", "dado_invalido", "nao_encontrado", "mesa_sem_configuracao"];

function assinarConexao(aviso: () => void) {
  window.addEventListener("online", aviso);
  window.addEventListener("offline", aviso);
  return () => {
    window.removeEventListener("online", aviso);
    window.removeEventListener("offline", aviso);
  };
}

/** `navigator.onLine`, atualizado nos eventos online/offline (no servidor, conectado). */
function useConectado(): boolean {
  return useSyncExternalStore(
    assinarConexao,
    () => navigator.onLine,
    () => true,
  );
}

export function MesasAoVivo({ inicial, somenteLeitura }: { inicial: EstadoDoSetor | null; somenteLeitura: boolean }) {
  const { estado, enviar, rejeicao, erro, recarregar } = useSetorAoVivo("mon", 2_000, { inicial, somenteLeitura });
  const conectado = useConectado();
  const gaveta = useSobreposicaoNaUrl("operadoras", "1");
  const correcao = useSobreposicaoNaUrl("mesa");
  const numeroEmCorrecao = correcao.valor !== null && /^\d+$/.test(correcao.valor) ? Number(correcao.valor) : null;

  const executar = useCallback(
    async (corpo: SemId<AcaoMontagem>): Promise<ResultadoAcao> => {
      let resposta: Response;
      try {
        resposta = await fetch("/api/tablet/montagem", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: novoId(), ...corpo }),
        });
      } catch {
        return { ok: false, erro: "sem_conexao" };
      }
      const lido = (await resposta.json().catch(() => null)) as { ok?: boolean; erro?: string } | null;
      if (resposta.ok && lido?.ok) {
        recarregar();
        return { ok: true };
      }
      const motivo = ERROS.find((e) => e === lido?.erro);
      // A mesa ou a operadora sumiu em outro aparelho: lê de novo para a tela acompanhar.
      if (motivo === "nao_encontrado") recarregar();
      return { ok: false, erro: (motivo ?? "recusado") satisfies ErroDaAcao };
    },
    [recarregar],
  );

  const acoes: AcoesMesas = useMemo(
    () => ({
      trocarOperadora: (mesaId, operadoraId) => executar({ acao: "mesa.operadora", mesaId, operadoraId }),
      trocarMedida: (mesaId, medidaId) => executar({ acao: "mesa.medida", mesaId, medidaId }),
      tirarUma: (mesa) => {
        if (mesa.medidaId === null) return;
        enviar({
          tipo: "registro",
          dados: {
            registroId: novoId(),
            tipoRegistro: "mon_placa",
            quantidade: -1,
            natureza: "ajuste",
            medidaId: mesa.medidaId,
            mesaId: mesa.id,
          },
        });
      },
      corrigir: (mesaId, quantidade, motivo) => executar({ acao: "mesa.corrigir", mesaId, quantidade, motivo }),
      adicionarMesa: () => executar({ acao: "mesa.criar", mesaId: novoId() }),
      criarOperadora: (nome) => executar({ acao: "operadora.criar", operadoraId: novoId(), nome }),
      removerOperadora: (operadoraId) => executar({ acao: "operadora.remover", operadoraId }),
    }),
    [executar, enviar],
  );

  return (
    <VistaMesas
      estado={estado}
      erro={erro && !estado}
      somenteLeitura={somenteLeitura}
      semConexao={!conectado || erro}
      acoes={acoes}
      operadorasAberta={gaveta.aberta}
      aoAbrirOperadoras={() => gaveta.abrir()}
      aoFecharOperadoras={gaveta.fechar}
      mesaEmCorrecao={numeroEmCorrecao}
      aoAbrirCorrecao={(numero) => correcao.abrir(String(numero))}
      aoFecharCorrecao={correcao.fechar}
      rejeicao={rejeicao ? textoDaRejeicao(rejeicao) : null}
    />
  );
}
