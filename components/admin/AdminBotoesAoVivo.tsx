"use client";

import { useAoVivo } from "@/hooks/useAoVivo";

import { AdminBotoes, type AcoesAdminBotoes } from "./AdminBotoes";
import type { PainelDeBotoes } from "./botoes-tela";

// Admin › Botões ESP32 ao vivo (SCRUM-89): começa com o que a página leu e consulta /api/admin/botoes a cada 5 s
// com a aba visível, para a situação e o último pulso mudarem sozinhos. Vale a leitura mais nova entre a da
// consulta e a que a página entrega de novo depois de uma ação.

const INTERVALO_MS = 5_000;

export function AdminBotoesAoVivo({ inicial, acoes }: { inicial: PainelDeBotoes; acoes: AcoesAdminBotoes }) {
  const { dados, erro, recarregar } = useAoVivo<PainelDeBotoes>("/api/admin/botoes", INTERVALO_MS, inicial);
  const painel = dados && Date.parse(dados.atualizadoEm) >= Date.parse(inicial.atualizadoEm) ? dados : inicial;
  return <AdminBotoes painel={painel} acoes={acoes} semAtualizar={erro} aoMudar={recarregar} />;
}
