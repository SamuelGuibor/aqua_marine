// Valores de exemplo de Admin › Tablets, tirados dos quadros Tela-AdminTablets-* do protótipo.
// O QR de cada tablet é gerado na galeria (components/admin/GaleriaAdmin.tsx), como na página real.
import type { AdminTabletsProps, TabletAdmin } from "@/components/vistas/VistaAdminTablets";
import type { EstadoDe } from "@/lib/telas/registro";

export type ExemploAdminTablets = Omit<AdminTabletsProps, "qrs" | "acoes">;

const tablets: TabletAdmin[] = [
  { id: "mont", nome: "Tablet Montagem", setorId: "mon", codigo: "TAB-MONT-01", vinculado: true },
  { id: "inj", nome: "Tablet Injetora", setorId: "inj", codigo: "TAB-INJE-02", vinculado: false },
  { id: "tes", nome: "Tablet Teste", setorId: "tes", codigo: "TAB-TEST-03", vinculado: false },
];

// Muitos tablets, nomes compridos e números de três dígitos: onde a lista e o painel estouram.
const NOMES_COMPRIDOS = [
  "Tablet Teste & Embalagem bancada do fundo, lado esquerdo",
  "Tablet Montagem mesa de conferência das placas grandes",
  "Tablet Injetora máquina 7 (turno da noite)",
];
const muitos: TabletAdmin[] = Array.from({ length: 14 }, (_, i) => {
  const setorId = (["inj", "mon", "tes"] as const)[i % 3];
  const prefixo = { inj: "INJE", mon: "MONT", tes: "TEST" }[setorId];
  return {
    id: `t${i}`,
    nome: NOMES_COMPRIDOS[i] ?? `Tablet ${["Injetora", "Montagem", "Teste"][i % 3]} ${i + 1}`,
    setorId,
    codigo: `TAB-${prefixo}-${115 + i}`,
    vinculado: i % 2 === 0,
  };
});

export const adminTablets: Record<EstadoDe<"admin-tablets">, ExemploAdminTablets> = {
  padrao: { tablets },
  aguardando: { tablets, inicial: { tablet: "inj" } },
  novo: { tablets, inicial: { modo: "novo" } },
  editar: { tablets, inicial: { tablet: "inj", modo: "editar" } },
  "confirmar-novo-id": { tablets, inicial: { tablet: "mont", confirmacao: "novo-id" } },
  "confirmar-desvincular": { tablets, inicial: { tablet: "mont", confirmacao: "desvincular" } },
  "erro-nome": { tablets, inicial: { modo: "novo", nome: "Tablet Montagem", erro: "nome_repetido" } },
  vazio: { tablets: [] },
  copiado: { tablets, inicial: { tablet: "mont", copiado: true } },
  limite: { tablets: muitos, inicial: { tablet: "t0" } },
};
