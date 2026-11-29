// Estados do painel de Mesas (SCRUM-53) e da gaveta de Operadoras (SCRUM-55) na galeria, com as mesas do quadro
// Tela-Mesas-TabletH: Helena nas mesas 1 (2 m, 31) e 2 (3 m, 21), Maiara na 3 (3 m, 44), Maria na 4 (3 m, 31),
// mesas 5 e 6 sem operadora e tamanho; total 127 placas · 6 mesas. A coluna ESP32 mostra "Sem botão" em todas
// (o vínculo do botão é o SCRUM-88). A caixa do lápis, a lista vazia e o sem conexão não têm quadro.
import type { ExemploMesas } from "@/components/vistas/VistaMesas";
import type { EstadoDe } from "@/lib/telas/registro";

import { estadoDeExemplo, idDaOperadora, MESAS_DO_QUADRO, type MesaDeExemplo } from "./montagem";

const padrao = estadoDeExemplo({ mesas: MESAS_DO_QUADRO });

/** Limite: 14 mesas (a lista rola sozinha, cabeçalho e rodapé parados) e um nome comprido. */
const MUITAS: MesaDeExemplo[] = [
  ...MESAS_DO_QUADRO.slice(0, 4),
  { numero: 5, operadora: "Joana Aparecida dos Santos Oliveira", metros: 5, placas: 1_204, pulso: "09:20:41" },
  ...Array.from({ length: 9 }, (_, i): MesaDeExemplo =>
    i % 3 === 2
      ? { numero: i + 6 }
      : { numero: i + 6, operadora: i % 2 ? "Maiara" : "Maria", metros: 4, placas: 10 + i, pulso: "09:0" + i + ":00" },
  ),
];

export const mesas: Record<EstadoDe<"mesas">, ExemploMesas> = {
  padrao: { estado: padrao },
  operadoras: { estado: padrao, operadorasAberta: true },
  // Tocou na lixeira de Helena (mesas 1 e 2): a confirmação na própria linha.
  "operadoras-remover": { estado: padrao, operadorasAberta: true, removendoOperadoraInicial: idDaOperadora("Helena") },
  // Digitou "maria" (já existe Maria) e tocou em Adicionar: o erro embaixo do campo.
  "operadoras-nome-repetido": {
    estado: padrao,
    operadorasAberta: true,
    novaOperadoraInicial: { nome: "maria", erro: "nome_repetido" },
  },
  corrigir: { estado: padrao, mesaEmCorrecao: 3 },
  "sem-pendentes": {
    estado: estadoDeExemplo({
      mesas: [
        ...MESAS_DO_QUADRO.slice(0, 4),
        { numero: 5, operadora: "Maria", metros: 4 },
        { numero: 6, operadora: "Maiara", metros: 5 },
      ],
    }),
  },
  "sem-conexao": { estado: padrao, semConexao: true },
  vazia: { estado: estadoDeExemplo({ mesas: [] }), operadorasAberta: true },
  "muitas-mesas": { estado: estadoDeExemplo({ mesas: MUITAS }) },
};
