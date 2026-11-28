import clsx from "clsx";
import Link from "next/link";

import { EFEITO_TOQUE } from "./estilos";
import { Icone } from "./Icone";

const TAMANHOS = {
  48: "h-12 w-12",
  52: "h-[52px] w-[52px]",
  // 48 no celular, 52 do tablet para cima (Setores, Mesas, Config. tablet).
  responsivo: "h-12 w-12 tablet:h-[52px] tablet:w-[52px]",
} as const;

export type BotaoVoltarProps = {
  href: string;
  /** aria-label, ex.: "Voltar para Setores". */
  rotulo: string;
  /** 48, 52 ou "responsivo" (48 no celular, 52 a partir do tablet). Padrão "responsivo". */
  tamanho?: keyof typeof TAMANHOS;
  className?: string;
};

export function BotaoVoltar({
  href,
  rotulo,
  tamanho = "responsivo",
  className,
}: BotaoVoltarProps) {
  return (
    <Link
      href={href}
      aria-label={rotulo}
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-12 border border-borda-controle bg-cartao text-texto",
        TAMANHOS[tamanho],
        EFEITO_TOQUE,
        className,
      )}
    >
      <Icone nome="voltar" tamanho={22} traco={2.5} />
    </Link>
  );
}
