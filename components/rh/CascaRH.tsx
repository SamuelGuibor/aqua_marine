import { type ReactNode, Suspense } from "react";

import { ProvedorMenuRH } from "./MenuRH";
import { type AbaRH, NavegacaoRH } from "./NavegacaoRH";
import { PainelExportar } from "./PainelExportar";
import { PainelMetas } from "./PainelMetas";

// Casca das telas do RH (SCRUM-66): "tela que cabe" (docs/larguras.md) com a barra do RH e o miolo.
// A página inteira rola em todas as larguras; no celular o topo e a barra de abas ficam parados e o miolo
// deixa 104 px embaixo para a barra de abas. Miolo: 24/40/64 no PC (até 1440 com a margem), 24/24/64 no tablet,
// 16/16/104 no celular; seções com 22 px entre elas (18 no celular).
// Usada pelo layout de app/(rh)/rh e pela galeria (que passa a aba ativa e o relógio parado).

export function CascaRH({
  abaAtiva,
  relogioFixo,
  children,
}: {
  abaAtiva?: AbaRH;
  relogioFixo?: string;
  children: ReactNode;
}) {
  return (
    <ProvedorMenuRH>
      <div className="casca-cabe bg-fundo text-texto">
        <NavegacaoRH abaAtiva={abaAtiva} relogioFixo={relogioFixo} />
        <main className="casca-cabe-miolo px-4 pb-[104px] pt-4 tablet:px-6 tablet:pb-16 tablet:pt-6 pc:px-10">
          <div className="mx-auto flex w-full min-w-0 max-w-[1360px] flex-col gap-[18px] tablet:gap-[22px]">{children}</div>
        </main>
      </div>
      {/* Painel Exportar (SCRUM-82): `?painel=exportar`, por cima de qualquer tela do RH. */}
      {/* Painel Metas (SCRUM-80): `?painel=metas`, por cima de qualquer tela do RH. */}
      <Suspense fallback={null}>
        <PainelExportar />
        <PainelMetas />
      </Suspense>
    </ProvedorMenuRH>
  );
}

/** Página do RH que ainda não tem card entregue: só o título (SCRUM-66; substituída pelo épico da tela). */
export function TelaProvisoriaRH({ titulo }: { titulo: string }) {
  return <h1 className="font-cond text-36 font-extrabold leading-none tablet:text-44">{titulo}</h1>;
}
