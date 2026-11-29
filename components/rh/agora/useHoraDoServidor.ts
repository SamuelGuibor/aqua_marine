"use client";

import { useEffect, useState } from "react";

// A hora do servidor estimada agora (SCRUM-67 CA4): a da última resposta (`base`) mais o tempo passado no aparelho
// desde que ela chegou, a cada 15 s (a tela mostra minutos inteiros). Com `fixo` (galeria), não anda.

const PASSO_MS = 15_000;

export function useHoraDoServidor(base: string | null, fixo = false): number {
  const [passado, setPassado] = useState<{ base: string | null; ms: number }>({ base: null, ms: 0 });
  useEffect(() => {
    if (!base || fixo) return;
    const chegou = Date.now();
    const t = setInterval(() => setPassado({ base, ms: Date.now() - chegou }), PASSO_MS);
    return () => clearInterval(t);
  }, [base, fixo]);
  if (!base) return 0;
  return new Date(base).getTime() + (passado.base === base ? passado.ms : 0);
}
