import { unstable_rethrow } from "next/navigation";
import { type ComponentType, Suspense } from "react";

import { corrigirLote } from "@/lib/acoes/correcao-registro";
import { lerSessao, paginaAcessoAoSetor } from "@/lib/auth/acesso";
import { historicoDoPeriodo } from "@/lib/consultas/historico";
import { type HistoricoDoSetor, lerMedida, lerPeriodo, PERIODO_PADRAO } from "@/lib/dominio/historico";
import type { SetorId } from "@/lib/dominio/tablets";
import { diaDe } from "@/lib/dominio/tempo";
import { type BuscaDaPagina, lerParametro } from "@/lib/url/parametros";

import type { VistaHistoricoProps } from "./comum";

// A página dos três históricos (SCRUM-63, 64, 65): `/fabrica/<setor>/historico?periodo=&medida=&dia=&busca=`.
// Somente leitura. O esqueleto (casca com cabeçalho e filtros, blocos no lugar do resumo e da lista) é o shell
// estático; atrás do <Suspense>: o acesso (tablet do setor, ou sessão de RH/Admin; tablet de outro setor vai para o
// dele), os parâmetros da URL e a leitura (hoje ao vivo, dias anteriores em cache). Falha na leitura = EstadoErro.

/** A vista do setor (`VistaHistInjetora`, `VistaHistMontagem`, `VistaHistTeste`); `busca` só o Teste usa. */
export type VistaDeHistorico = ComponentType<VistaHistoricoProps & { busca: string }>;

type PropsDaPagina = { setor: SetorId; Vista: VistaDeHistorico; searchParams: Promise<BuscaDaPagina> };

export function PaginaHistorico({ setor, Vista, searchParams }: PropsDaPagina) {
  return (
    <Suspense fallback={<Vista periodo={PERIODO_PADRAO} medida={null} historico={null} estado="carregando" hoje="" busca="" />}>
      <Historico setor={setor} Vista={Vista} searchParams={searchParams} />
    </Suspense>
  );
}

async function Historico({ setor, Vista, searchParams }: PropsDaPagina) {
  await paginaAcessoAoSetor(setor);
  const sessao = await lerSessao();
  const podeCorrigir = sessao?.papel === "rh" || sessao?.papel === "admin";
  const busca = await searchParams;
  const periodo = lerPeriodo(lerParametro(busca, "periodo"));
  const medida = lerMedida(lerParametro(busca, "medida"));
  let historico: HistoricoDoSetor | null = null;
  try {
    historico = await historicoDoPeriodo(setor, periodo, medida);
  } catch (erro) {
    unstable_rethrow(erro);
    console.error(`Histórico (${setor}): falha ao ler`, erro);
  }
  return (
    <Vista
      periodo={periodo}
      medida={medida}
      historico={historico}
      estado={historico ? "pronto" : "erro"}
      hoje={historico?.hoje ?? diaDe(new Date())}
      diaInicial={lerParametro(busca, "dia")}
      busca={lerParametro(busca, "busca") ?? ""}
      corrigirLote={podeCorrigir ? corrigirLote : undefined}
    />
  );
}
