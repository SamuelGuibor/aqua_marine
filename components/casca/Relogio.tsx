"use client";

import { useEffect, useState } from "react";

import { formatarData, formatarHora } from "@/lib/formatar";

// Relógio do aparelho no fuso da fábrica (SCRUM-40 e SCRUM-45). Vazio no servidor (a hora não entra no
// shell estático) e preenchido logo ao montar; muda sozinho na virada de cada minuto.
// Formatos: "Terça, 03/11 · 15:36" (Área), "15:36" (barra do operador), "Terça, 03/11" (data da barra).

export type FormatoRelogio = "data-hora" | "hora" | "data";

export type RelogioProps = {
  formato?: FormatoRelogio;
  /** Galeria: texto fixo, sem relógio andando. */
  fixo?: string;
  className?: string;
};

export function textoDoRelogio(agora: Date, formato: FormatoRelogio = "data-hora"): string {
  if (formato === "hora") return formatarHora(agora);
  if (formato === "data") return formatarData(agora);
  return `${formatarData(agora)} · ${formatarHora(agora)}`;
}

export function Relogio({ formato = "data-hora", fixo, className }: RelogioProps) {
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

  const texto = fixo ?? (agora ? textoDoRelogio(agora, formato) : "");
  return (
    <time dateTime={agora?.toISOString()} className={className}>
      {texto}
    </time>
  );
}
