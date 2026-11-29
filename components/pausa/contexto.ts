"use client";

import { createContext } from "react";

// Avisa a pausa da tela de setor (ProvedorPausa) de cada +1 que o miolo enviou, com a hora do toque (ISO).
// Fica num arquivo só dele para o hook do miolo (useSetorAoVivo) não importar os componentes da pausa.
export const ContextoAvisoDeToque = createContext<((em: string) => void) | null>(null);
