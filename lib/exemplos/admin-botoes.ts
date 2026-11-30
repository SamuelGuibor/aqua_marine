// Valores de exemplo de Admin › Botões ESP32 (SCRUM-89). O protótipo não tem quadro: os nomes seguem as mesas
// de exemplo (só a mesa 1 com botão) e há um botão em cada situação.
import type { BotaoAdmin, PainelDeBotoes, VistaAdminBotoesProps } from "@/components/vistas/VistaAdminBotoes";
import type { EstadoDe } from "@/lib/telas/registro";

export type ExemploAdminBotoes = Omit<VistaAdminBotoesProps, "acoes" | "aoMudar">;

const mesa = (numero: number, botaoId: string | null = null) => ({ id: `m${numero}`, numero, botaoId });

const botao = (id: string, parte: Partial<BotaoAdmin> & Pick<BotaoAdmin, "nome">): BotaoAdmin => ({
  id,
  mesaId: null,
  mesaNumero: null,
  porta: null,
  situacao: "funcionando",
  ultimoSinal: "Hoje, 09:49",
  ultimoPulso: "Hoje, 09:17",
  firmware: "1.0.0",
  wifi: "-58 dBm · ótimo",
  ...parte,
});

const botoes: BotaoAdmin[] = [
  botao("b1", { nome: "Botão da mesa 1", mesaId: "m1", mesaNumero: 1, porta: 1 }),
  botao("b2", {
    nome: "Botão da mesa 2",
    mesaId: "m2",
    mesaNumero: 2,
    situacao: "sem-sinal",
    ultimoSinal: "Ontem, 18:02",
    ultimoPulso: "Ontem, 17:58",
    wifi: "-79 dBm · fraco",
  }),
  botao("b3", {
    nome: "Botão novo",
    mesaId: "m3",
    mesaNumero: 3,
    situacao: "nunca-conectou",
    ultimoSinal: null,
    ultimoPulso: null,
    firmware: null,
    wifi: null,
  }),
  botao("b4", { nome: "Botão reserva", situacao: "desativado", ultimoSinal: "26/11/2026, 16:40", ultimoPulso: null }),
];

const painel: PainelDeBotoes = {
  atualizadoEm: "2026-11-27T12:49:57.000Z",
  botoes,
  mesas: [mesa(1, "b1"), mesa(2, "b2"), mesa(3, "b3"), mesa(4), mesa(5), mesa(6)],
};

const TOKEN = "3f0c8a51-6d2e-4b7a-9c1f-0a5e7d93b214.1.k7Qw2Zr9Tn4XbVm1Lp8Ys3Hd6Fc0Ja5Ug_EiOo-RtBn";

// Muitos botões, nomes compridos e datas completas: onde a lista e o painel estouram.
const muitos: BotaoAdmin[] = Array.from({ length: 14 }, (_, i) =>
  botao(`l${i}`, {
    nome:
      i === 0
        ? "Botão da bancada do fundo, lado esquerdo, perto da porta"
        : i === 1
          ? "BotãoDaMesaSemEspaçoNenhumNoNomeInteiro"
          : `Botão ${i + 1}`,
    mesaId: `m${100 + i}`,
    mesaNumero: 100 + i,
    porta: 999,
    situacao: (["funcionando", "sem-sinal", "nunca-conectou", "desativado"] as const)[i % 4],
    ultimoSinal: "26/11/2026, 18:02",
    ultimoPulso: "26/11/2026, 18:02",
    firmware: "1.0.0-rc.1+bancada",
    wifi: "-88 dBm · muito fraco",
  }),
);

export const adminBotoes: Record<EstadoDe<"admin-botoes">, ExemploAdminBotoes> = {
  padrao: { painel },
  token: { painel, inicial: { botao: "b1", token: TOKEN } },
  copiado: { painel, inicial: { botao: "b1", token: TOKEN, copiado: true } },
  "nunca-conectou": { painel, inicial: { botao: "b3" } },
  desativado: { painel, inicial: { botao: "b4" } },
  novo: { painel, inicial: { modo: "novo" } },
  editar: { painel, inicial: { botao: "b2", modo: "editar" } },
  "confirmar-novo-token": { painel, inicial: { botao: "b1", confirmacao: "novo-token" } },
  "confirmar-desativar": { painel, inicial: { botao: "b1", confirmacao: "desativar" } },
  "erro-mesa": { painel, inicial: { modo: "novo", nome: "Botão reserva 2", erro: "mesa_ocupada" } },
  vazio: { painel: { ...painel, botoes: [], mesas: painel.mesas.map((m) => ({ ...m, botaoId: null })) } },
  "sem-atualizar": { painel, semAtualizar: true },
  limite: {
    painel: { ...painel, botoes: muitos },
    inicial: { botao: "l0", token: TOKEN },
  },
};
