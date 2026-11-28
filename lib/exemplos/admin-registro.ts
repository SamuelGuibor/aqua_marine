// Valores de exemplo de Admin › Registro de ações (SCRUM-43; sem quadro no protótipo).
// Ações do próprio épico (tablets, usuários, entrada), já em português como a página entrega.
import type { AcaoRegistrada, VistaAdminRegistroProps } from "@/components/vistas/VistaAdminRegistro";
import type { EstadoDe } from "@/lib/telas/registro";

const itens: AcaoRegistrada[] = [
  {
    id: "120",
    quando: "Hoje, 09:52",
    quandoCompleto: "28/11/2026 às 09:52:10",
    quem: "Samuel",
    quemDetalhe: "Administração",
    acao: "Tablet criado",
    onde: "Tablet Injetora 2",
    antes: [],
    depois: [
      { campo: "nome", nome: "Nome", valor: "Tablet Injetora 2" },
      { campo: "setor_id", nome: "Setor", valor: "Injetora" },
      { campo: "codigo", nome: "ID", valor: "TAB-INJE-04" },
    ],
  },
  {
    id: "119",
    quando: "Hoje, 09:50",
    quandoCompleto: "28/11/2026 às 09:50:41",
    quem: "Samuel",
    quemDetalhe: "Administração",
    acao: "Tablet editado",
    onde: "Tablet Teste",
    antes: [
      { campo: "nome", nome: "Nome", valor: "Tablet Embalagem" },
      { campo: "setor_id", nome: "Setor", valor: "Montagem" },
    ],
    depois: [
      { campo: "nome", nome: "Nome", valor: "Tablet Teste" },
      { campo: "setor_id", nome: "Setor", valor: "Teste & Embalagem" },
    ],
  },
  {
    id: "118",
    quando: "Hoje, 09:49",
    quandoCompleto: "28/11/2026 às 09:49:57",
    quem: "Samuel",
    quemDetalhe: "Administração",
    acao: "Entrou no sistema",
    onde: "Samuel",
    antes: [],
    depois: [],
  },
  {
    id: "117",
    quando: "Hoje, 07:31",
    quandoCompleto: "28/11/2026 às 07:31:02",
    quem: "Tablet Montagem",
    quemDetalhe: "Tablet",
    acao: "Tablet vinculado",
    onde: "Tablet Montagem",
    antes: [],
    depois: [{ campo: "vinculo_id", nome: "Vínculo", valor: "9f1c2a7e-5b3d-4e8f-a1c6-2d4b6e8f0a13" }],
  },
  {
    id: "116",
    quando: "Hoje, 07:12",
    quandoCompleto: "28/11/2026 às 07:12:44",
    quem: "Sistema",
    acao: "Senha recusada",
    onde: "Usuário",
    antes: [],
    depois: [{ campo: "motivo", nome: "Motivo", valor: "Senha incorreta" }],
  },
  {
    id: "115",
    quando: "Ontem, 18:02",
    quandoCompleto: "27/11/2026 às 18:02:19",
    quem: "Gustavo",
    quemDetalhe: "Administração",
    acao: "Senha redefinida",
    onde: "Marta (RH)",
    antes: [{ campo: "versao", nome: "Versão da senha", valor: "1" }],
    depois: [{ campo: "versao", nome: "Versão da senha", valor: "2" }],
  },
  {
    id: "114",
    quando: "Ontem, 17:55",
    quandoCompleto: "27/11/2026 às 17:55:03",
    quem: "Gustavo",
    quemDetalhe: "Administração",
    acao: "Usuário desativado",
    onde: "Joana Ferreira",
    antes: [{ campo: "ativo", nome: "Situação", valor: "Ativo" }],
    depois: [{ campo: "ativo", nome: "Situação", valor: "Desativado" }],
  },
  {
    id: "113",
    quando: "26/11/2026, 16:40",
    quandoCompleto: "26/11/2026 às 16:40:12",
    quem: "Samuel",
    quemDetalhe: "Administração",
    acao: "Novo ID do tablet gerado",
    onde: "Tablet Injetora",
    antes: [{ campo: "codigo", nome: "ID", valor: "TAB-INJE-02" }],
    depois: [
      { campo: "codigo", nome: "ID", valor: "TAB-INJE-05" },
      { campo: "revogado_motivo", nome: "Motivo", valor: "Novo ID gerado" },
    ],
  },
];

const soTablets = itens.filter((i) => i.acao.startsWith("Tablet") || i.acao.startsWith("Novo ID"));

const base = { pagina: 1, temMais: false, caminho: "/dev/telas/admin-registro" } as const;

export const adminRegistro: Record<EstadoDe<"admin-registro">, VistaAdminRegistroProps> = {
  padrao: { ...base, itens, periodo: "7", grupo: null, temMais: true, outrosParametros: { estado: "padrao" } },
  filtrado: { ...base, itens: soTablets, periodo: "30", grupo: "tablets", outrosParametros: { estado: "filtrado" } },
  detalhe: { ...base, itens, periodo: "7", grupo: null, acaoInicial: "119", outrosParametros: { estado: "detalhe" } },
  vazio: { ...base, itens: [], periodo: "hoje", grupo: "estoque", outrosParametros: { estado: "vazio" } },
};
