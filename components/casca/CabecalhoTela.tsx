import clsx from "clsx";
import type { ReactNode } from "react";

import { BotaoVoltar } from "@/components/base/BotaoVoltar";
import { RotuloSetor } from "@/components/base/RotuloSetor";
import { Logo } from "@/components/Logo";
import type { SetorId } from "@/lib/dominio/tablets";

// Cabeçalho de tela (SCRUM-45): Setores, Mesas, Históricos, Configurar tablet. Voltar, sobretítulo na cor do
// setor, título, subtítulo, ações à direita e o logo. Do tablet para cima: 1 linha de 80 a 88 px; no celular a
// altura é automática e as ações descem para uma linha própria. Navegação é só o voltar (sem menu nem abas).

export type CabecalhoTelaProps = {
  hrefVoltar: string;
  /** aria-label do voltar, ex.: "Voltar para Setores". */
  rotuloVoltar: string;
  /** Sobretítulo com o quadradinho e a cor do setor (ex.: "Injetora · Histórico"). */
  sobretitulo?: { setor: SetorId; texto?: string };
  titulo: string;
  subtitulo?: string;
  /** Botões e filtros à direita. */
  acoes?: ReactNode;
  /** Logo à direita, a partir de 1280. */
  logo?: boolean;
  /** Voltar com 52 px também no celular (Históricos). */
  voltar52?: boolean;
  className?: string;
};

export function CabecalhoTela({
  hrefVoltar,
  rotuloVoltar,
  sobretitulo,
  titulo,
  subtitulo,
  acoes,
  logo = true,
  voltar52 = false,
  className,
}: CabecalhoTelaProps) {
  return (
    <header
      className={clsx(
        "flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b border-borda-nav bg-nav px-3 py-3 tablet:min-h-[80px] tablet:flex-nowrap tablet:px-6 tablet:py-3.5 posto:min-h-[88px]",
        className,
      )}
    >
      <BotaoVoltar href={hrefVoltar} rotulo={rotuloVoltar} tamanho={voltar52 ? 52 : "responsivo"} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {sobretitulo && (
          <RotuloSetor
            setor={sobretitulo.setor}
            caixaAlta
            tamanho={14}
            quadrado={12}
            sufixo={sobretitulo.texto}
            className="leading-tight"
          />
        )}
        <h1 className="font-cond text-26 font-extrabold leading-none text-texto tablet:text-32">{titulo}</h1>
        {subtitulo && <p className="text-15 leading-tight text-texto-apoio tablet:text-16">{subtitulo}</p>}
      </div>
      {acoes && (
        <div className="flex basis-full flex-wrap items-center gap-2.5 tablet:basis-auto tablet:flex-nowrap">
          {acoes}
        </div>
      )}
      {logo && <Logo forma="simbolo" tamanho={44} className="hidden posto:block" />}
    </header>
  );
}
