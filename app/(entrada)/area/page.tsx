import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { EsqueletoProducao } from "@/components/entrada/EsqueletoProducao";
import { ProducaoAoVivo } from "@/components/entrada/ProducaoAoVivo";
import { paraArea, type ResumoDaArea } from "@/components/entrada/producao";
import { EsqueletoRodape, RodapeDaArea } from "@/components/entrada/RodapeDaArea";
import { VistaArea } from "@/components/vistas/VistaArea";
import { sair } from "@/lib/acoes/acesso";
import { lerTabletDoAparelho, paginaExigeRH } from "@/lib/auth/acesso";
import { resumoAgora } from "@/lib/consultas/agora";

// /area (SCRUM-40). Shell estático: cabeçalho, título, cartão RH e rodapé. Atrás de <Suspense>,
// cada um conferindo a sessão (sem sessão → /entrar): a produção de hoje (resumo do SCRUM-39,
// depois atualizado a cada 5 s pelo /api/agora) e o rodapé (link Admin e nota do vínculo).

export const metadata: Metadata = {
  title: "Para onde você vai? · AquaPulse",
};

export default function PaginaArea() {
  return (
    <VistaArea
      sair={sair}
      producao={
        <Suspense fallback={<EsqueletoProducao />}>
          <ProducaoDoServidor />
        </Suspense>
      }
      rodape={
        <Suspense fallback={<EsqueletoRodape />}>
          <RodapeDoServidor />
        </Suspense>
      }
    />
  );
}

async function ProducaoDoServidor() {
  await paginaExigeRH();
  let inicial: ResumoDaArea | null = null;
  try {
    inicial = paraArea(await resumoAgora());
  } catch (erro) {
    unstable_rethrow(erro);
    // Sem leitura: as linhas mostram "—" e "Não foi possível atualizar"; o polling tenta de novo.
    console.error("Área: falha ao ler a produção de hoje", erro);
  }
  return <ProducaoAoVivo inicial={inicial} />;
}

async function RodapeDoServidor() {
  const sessao = await paginaExigeRH();
  const aparelho = await lerTabletDoAparelho();
  return (
    <RodapeDaArea
      admin={sessao.papel === "admin"}
      aparelho={aparelho ? { nome: aparelho.nome, setorNome: aparelho.setorNome } : null}
    />
  );
}
