"use client";

import { useEffect, useState } from "react";

import { formatarData, formatarHora } from "@/lib/formatar";

// Relógio da Área: "Terça, 03/11 · 15:36" no fuso da fábrica. Vazio no servidor (a hora não entra
// no shell estático) e preenchido ao montar; muda na virada de cada minuto.

export type RelogioProps = {
  /** Galeria: texto fixo, sem relógio andando. */
  fixo?: string;
  className?: string;
};

export function textoDoRelogio(agora: Date): string {
  return `${formatarData(agora)} · ${formatarHora(agora)}`;
}

export function Relogio({ fixo, className }: RelogioProps) {
  const [agora, setAgora] = useState<Date | null>(null);

  useEffect(() => {
    if (fixo !== undefined) return;
    let proximo: ReturnType<typeof setTimeout>;
    const atualizar = () => {
      const agoraMesmo = new Date();
      setAgora(agoraMesmo);
      // Logo depois da virada do minuto.
      proximo = setTimeout(atualizar, 60_000 - (agoraMesmo.getTime() % 60_000) + 50);
    };
    proximo = setTimeout(atualizar, 0);
    return () => clearTimeout(proximo);
  }, [fixo]);

  const texto = fixo ?? (agora ? textoDoRelogio(agora) : "");
  return (
    <time dateTime={agora?.toISOString()} className={className}>
      {texto}
    </time>
  );
}
