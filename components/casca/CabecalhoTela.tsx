import clsx from "clsx";
import type { ReactNode } from "react";

import { BotaoVoltar } from "@/components/base/BotaoVoltar";
import { RotuloSetor } from "@/components/base/RotuloSetor";
import { Logo } from "@/components/Logo";
import type { SetorId } from "@/lib/dominio/tablets";

// Cabeçalho de tela (SCRUM-45): Setores, Mesas, Históricos, Configurar tablet. Voltar, sobretítulo, título (28 px),
// subtítulo opcional, ações à direita e o logo. Do tablet para cima: 1 linha de 80 a 88 px (mínimo 80 a partir de
// 768 e 88 a partir de 1280; com subtítulo continua dentro disso). No celular a altura é automática e as ações
// descem para uma linha própria. Navegação é só o voltar (sem menu nem abas).

export type CabecalhoTelaProps = {
  hrefVoltar: string;
  /** aria-label do voltar, ex.: "Voltar para Setores". */
  rotuloVoltar: string;
  /**
   * Sobretítulo em caixa alta: com `setor`, quadradinho e cor do setor ("INJETORA · HISTÓRICO"); sem, só o texto
   * em cinza ("FÁBRICA", de Setores).
   */
  sobretitulo?: { setor: SetorId; texto?: string } | { setor?: undefined; texto: string };
  titulo: string;
  /** Linha de apoio embaixo do título (ex.: Configurar tablet); cabe nos 80 a 88 px. */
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
        "flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b border-borda-nav bg-nav px-3 py-3 tablet:min-h-[80px] tablet:flex-nowrap tablet:px-6 tablet:py-2 posto:min-h-[88px]",
        className,
      )}
    >
      <BotaoVoltar href={hrefVoltar} rotulo={rotuloVoltar} tamanho={voltar52 ? 52 : "responsivo"} />
      <div className="flex min-w-0 flex-1 flex-col gap-1 tablet:gap-0.5">
        {sobretitulo?.setor ? (
          <RotuloSetor
            setor={sobretitulo.setor}
            caixaAlta
            tamanho={14}
            quadrado={12}
            sufixo={sobretitulo.texto}
            className="leading-tight"
          />
        ) : (
          sobretitulo && (
            <span className="text-14 font-bold uppercase leading-tight tracking-[.12em] text-texto-apoio">
              {sobretitulo.texto}
            </span>
          )
        )}
        <h1 className="font-cond text-26 font-extrabold leading-none text-texto tablet:text-28">{titulo}</h1>
        {subtitulo && <p className="text-15 leading-tight text-texto-apoio">{subtitulo}</p>}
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
