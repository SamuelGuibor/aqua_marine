"use client";

import { useEffect, useState } from "react";

// "Agora" das telas de operador (tempo do lote, tempo ativo, ritmo e previsão). A primeira pintura usa a hora do
// servidor (`inicial`, a do estado lido) para o HTML do servidor e o da hidratação serem iguais; depois segue o
// relógio do aparelho a cada 10 s. Com `fixo` (galeria), a hora não anda.

const PASSO_MS = 10_000;

export function useAgora(inicial: string, fixo?: string): Date {
  const [agora, setAgora] = useState(() => new Date(fixo ?? inicial));
  useEffect(() => {
    if (fixo) return;
    const primeiro = setTimeout(() => setAgora(new Date()), 0);
    const passo = setInterval(() => setAgora(new Date()), PASSO_MS);
    return () => {
      clearTimeout(primeiro);
      clearInterval(passo);
    };
  }, [fixo]);
  return fixo ? new Date(fixo) : agora;
}
