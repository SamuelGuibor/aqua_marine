// Valores de exemplo da tela RH · Pedidos e estoque (SCRUM-74, 75, 76), quadros RH2-Pedidos-* (docs/mapa/rh-pedidos.md):
// terça 10/11 às 09:45, 384 pacotes disponíveis de 3 m (mais os 100 reservados para a OP-00015, Concluída e não
// expedida), 36, 33, 25, 23, 27 pacotes nos 5 dias com embalagem e 12 hoje. 2, 4 e 5 m sem dados.
// Sem banco: os tipos vêm da consulta, os valores são escritos à mão.
import type { GaleriaPedidosProps } from "@/components/vistas/GaleriaPedidos";
import type { EntradaPorDia, MedidaDoEstoque, Movimentacao, OPDoPedido, PedidosEEstoque } from "@/lib/consultas/pedidos";
import type { EstadoDe } from "@/lib/telas/registro";

type Dados = Omit<PedidosEEstoque, "versao" | "atualizadoEm">;

const HOJE = "2026-11-10";

function medida(id: number, comprimentoM: number, m: Partial<MedidaDoEstoque> = {}): MedidaDoEstoque {
  return {
    id,
    comprimentoM,
    areaM2: comprimentoM / 2,
    minimo: null,
    fisico: 0,
    reservado: 0,
    disponivel: 0,
    placas: 0,
    placasDisponiveis: 0,
    movimentos: 0,
    situacao: "sem_dados",
    expedidoNoMes: 0,
    ...m,
  };
}

const M3: MedidaDoEstoque = medida(2, 3, {
  fisico: 484,
  reservado: 100,
  disponivel: 384,
  placas: 4840,
  placasDisponiveis: 3840,
  movimentos: 186,
  situacao: "ok",
});

const MEDIDAS = [medida(1, 2), M3, medida(3, 4), medida(4, 5)];

const DIAS: [string, number][] = [
  ["2026-11-03", 36],
  ["2026-11-04", 33],
  ["2026-11-05", 25],
  ["2026-11-06", 23],
  ["2026-11-09", 27],
  ["2026-11-10", 12],
];

const ENTRADAS: EntradaPorDia[] = DIAS.map(([dia, pacotes]) => ({ dia, medidaId: 2, pacotes }));

function entrada(dia: string, pacotes: number, medidaIds = [2], hora = "23:00"): Movimentacao {
  const hoje = dia === HOJE;
  return {
    id: `entrada-${dia}`,
    tipo: "entrada",
    em: hoje ? "2026-11-10T12:45:00.000Z" : `${dia}T${hora}:00.000Z`,
    dia,
    soDia: !hoje,
    detalhe: hoje ? "Pacotes finalizados · Tablet Teste/Embalagem" : "Pacotes finalizados no dia",
    medidaIds,
    pacotes,
    opId: null,
  };
}

const MOVIMENTACOES: Movimentacao[] = [...DIAS].reverse().map(([dia, n]) => entrada(dia, n));

function op(numero: number, o: Partial<OPDoPedido> = {}): OPDoPedido {
  return {
    id: `00000000-0000-4000-8000-${String(numero).padStart(12, "0")}`,
    numero,
    codigo: `OP-${String(numero).padStart(5, "0")}`,
    cliente: null,
    medidaId: 2,
    pedidos: 100,
    reservados: 100,
    expedidos: 0,
    dataEntrega: "2026-10-01",
    observacao: null,
    estado: "concluida",
    criadaEm: "2026-09-22T13:10:00.000Z",
    expedidaEm: null,
    placas: 1000,
    ...o,
  };
}

const OP15 = op(15);

const PADRAO: Dados = {
  dia: HOJE,
  ultimoDadoEm: "2026-11-10T12:45:00.000Z",
  medidas: MEDIDAS,
  entradasPorDia: ENTRADAS,
  ultimaEntradaHoje: [{ medidaId: 2, em: "2026-11-10T12:45:00.000Z" }],
  ops: [OP15],
  contagens: { aberta: 0, em_producao: 0, concluida: 1, entregue: 0 },
  movimentacoes: MOVIMENTACOES,
};

// Mais OP e os outros tipos de movimento (reserva, expedição, ajuste), com 2 e 4 m no estoque.
const VARIAS_OPS: OPDoPedido[] = [
  OP15,
  op(16, { cliente: "Construtora Horizonte", pedidos: 40, reservados: 18, estado: "em_producao", dataEntrega: "2026-11-20", placas: 180 }),
  op(17, { cliente: "Casa & Telhado", medidaId: 3, pedidos: 30, reservados: 0, estado: "aberta", dataEntrega: "2026-11-28", placas: 0 }),
  op(18, { cliente: null, medidaId: 1, pedidos: 12, reservados: 0, estado: "aberta", dataEntrega: null, placas: 0 }),
  op(14, { cliente: "Obra Jardim Sul", pedidos: 60, reservados: 0, expedidos: 60, estado: "concluida", dataEntrega: "2026-11-05", expedidaEm: "2026-11-06T17:00:00.000Z", placas: 600 }),
];

const VARIAS: Dados = {
  ...PADRAO,
  medidas: [
    medida(1, 2, { fisico: 8, disponivel: 8, placas: 80, placasDisponiveis: 80, movimentos: 3, situacao: "abaixo_do_minimo", minimo: 20 }),
    { ...M3, fisico: 502, reservado: 118, placas: 5020, placasDisponiveis: 3840, expedidoNoMes: 60 },
    medida(3, 4, { fisico: 0, disponivel: 0, placas: 0, movimentos: 4, situacao: "ok" }),
    medida(4, 5),
  ],
  entradasPorDia: [...ENTRADAS, { dia: "2026-11-09", medidaId: 1, pacotes: 5 }, { dia: "2026-11-09", medidaId: 3, pacotes: 3 }],
  ops: VARIAS_OPS,
  contagens: { aberta: 2, em_producao: 1, concluida: 1, entregue: 1 },
  movimentacoes: [
    entrada(HOJE, 12),
    {
      id: "reserva-hoje",
      tipo: "reserva",
      em: "2026-11-10T12:40:00.000Z",
      dia: HOJE,
      soDia: false,
      detalhe: "Separado para OP-00016",
      medidaIds: [2],
      pacotes: 12,
      opId: VARIAS_OPS[1].id,
    },
    {
      id: "ajuste-1",
      tipo: "ajuste",
      em: "2026-11-10T11:30:00.000Z",
      dia: HOJE,
      soDia: false,
      detalhe: "Marina (RH) · contagem do estoque de 4 m",
      medidaIds: [3],
      pacotes: -3,
      opId: null,
    },
    entrada("2026-11-09", 35, [1, 2, 3]),
    {
      id: "exp-14",
      tipo: "expedicao",
      em: "2026-11-06T17:00:00.000Z",
      dia: "2026-11-06",
      soDia: false,
      detalhe: "Saída da OP-00014 para o cliente",
      medidaIds: [2],
      pacotes: -60,
      opId: VARIAS_OPS[4].id,
    },
    ...MOVIMENTACOES.slice(2),
  ],
};

const LIMITE: Dados = {
  ...VARIAS,
  medidas: VARIAS.medidas.map((m) => (m.id === 2 ? { ...m, fisico: 12_480, reservado: 2_100, disponivel: 10_380, placas: 124_800, placasDisponiveis: 103_800, expedidoNoMes: 4_820 } : m)),
  ops: [
    ...VARIAS_OPS.map((o) => (o.numero === 16 ? { ...o, cliente: "Construtora e Incorporadora Horizonte Azul do Litoral Paranaense Ltda." } : o)),
    ...Array.from({ length: 24 }, (_, i) =>
      op(100 + i, { cliente: `Cliente ${i + 1}`, dataEntrega: `2026-10-${String((i % 28) + 1).padStart(2, "0")}`, pedidos: 1200, reservados: 1200, placas: 12_000 }),
    ),
  ],
  contagens: { aberta: 2, em_producao: 1, concluida: 25, entregue: 1 },
};

const SEM_NADA: Dados = {
  dia: HOJE,
  ultimoDadoEm: null,
  medidas: [medida(1, 2), medida(2, 3), medida(3, 4), medida(4, 5)],
  entradasPorDia: [],
  ultimaEntradaHoje: [],
  ops: [],
  contagens: { aberta: 0, em_producao: 0, concluida: 0, entregue: 0 },
  movimentacoes: [],
};

const base: GaleriaPedidosProps = { relogioFixo: "09:49", dados: PADRAO, falhou: false, filtro: null, op: null };

export const rhPedidos: Record<EstadoDe<"rh-pedidos">, GaleriaPedidosProps> = {
  padrao: base,
  "medida-3": { ...base, filtro: 3 },
  "medida-4": { ...base, filtro: 4 },
  dica: { ...base, dicaInicial: "hoje" },
  folha: { ...base, folhaInicial: true, filtro: 3 },
  "op-aberta": { ...base, op: "OP-00015" },
  expedir: { ...base, op: "OP-00015", expedirInicial: true },
  "nova-op": { ...base, painelInicial: "nova" },
  "editar-op": { ...base, op: "OP-00015", painelInicial: "editar" },
  minimos: { ...base, painelInicial: "minimos" },
  ajuste: { ...base, painelInicial: "ajuste" },
  "varias-ops": { ...base, dados: VARIAS, todasInicial: true },
  "op-parcial": { ...base, dados: VARIAS, op: "OP-00016" },
  "busca-vazia": { ...base, buscaInicial: "zzz" },
  "aba-abertas": { ...base, dados: VARIAS, abaInicial: "aberta" },
  vazio: { ...base, dados: SEM_NADA },
  carregando: { ...base, dados: null },
  erro: { ...base, dados: null, falhou: true },
  limite: { ...base, dados: LIMITE },
};
