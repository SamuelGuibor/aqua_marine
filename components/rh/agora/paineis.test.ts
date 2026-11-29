// Painéis da seção Setores (SCRUM-68) com os dados do protótipo (lib/exemplos/rh-agora.ts).
import { describe, expect, it } from "vitest";

import { AGORA_EXEMPLO, agoraDeExemplo, agoraSemProducao } from "@/lib/exemplos/rh-agora";

import { paineisDoAgora, tempoDaInjetora } from "./paineis";

const ladrilhos = (l: { rotulo: string; valor: string }[]) => l.map((x) => `${x.rotulo} ${x.valor}`);

describe("Painéis com os dados do protótipo (CA1)", () => {
  const p = paineisDoAgora(agoraDeExemplo(), null);

  it("Injetora: 76 boas · 3 perdas · 0 vazios, lote 3 m, ciclos pela regra (1 ciclo por perda, sem vazios)", () => {
    expect(p.inj.vazio).toBeNull();
    expect(p.inj.etiqueta).toBe("lote 3 m · 1,5 m²");
    expect(p.inj.placas.map((x) => `${x.texto} ${x.rotulo}`)).toEqual(["76 boas", "3 perdas", "0 vazios"]);
    // O protótipo escreve 156 e 4; com 76 boas de 2 ciclos e 3 perdas a regra dá 155 e 3 (ver .card/contexto.md).
    expect(ladrilhos(p.inj.ladrilhos)).toEqual(["Ciclos 155", "Ciclos perdidos 3", "Área 114 m²"]);
  });

  it("Montagem: Helena 65, Maiara 54, Maria 39, Daniel 3 (sem mesa); 6 mesas, 5 e 6 vagas; Área 219,5 m², 4 operadoras", () => {
    expect(p.mon.operadoras.map((o) => [o.nome, o.total, o.semMesa])).toEqual([
      ["Helena", 65, false],
      ["Maiara", 54, false],
      ["Maria", 39, false],
      ["Daniel", 3, true],
    ]);
    expect(p.mon.operadoras[0].largura).toBe(100);
    expect(p.mon.operadoras[0].detalhe).toBe("Mesa 1 · 2 m · 1 m² · 44 / Mesa 2 · 3 m · 1,5 m² · 21");
    expect(p.mon.mesas.map((m) => [m.rotulo, m.ocupada, m.quantidade, m.operadora, m.medida])).toEqual([
      ["Mesa 1", true, 44, "Helena", "2 m"],
      ["Mesa 2", true, 21, "Helena", "3 m"],
      ["Mesa 3", true, 54, "Maiara", "3 m"],
      ["Mesa 4", true, 39, "Maria", "3 m"],
      ["Mesa 5", false, 0, null, null],
      ["Mesa 6", false, 0, null, null],
    ]);
    expect(ladrilhos(p.mon.ladrilhos)).toEqual(["Área 219,5 m²", "Operadoras 4"]);
    expect(p.mon.ultimoEm).toBe("2026-11-10T12:49:12.000Z");
  });

  it("Teste & Embalagem: 120 embaladas · 7 caninho · 12 cabeçote; 139 testadas; Reprovadas 19, Perda 13,7%", () => {
    expect(p.tes.testadas).toBe(139);
    expect(p.tes.resultado.map((x) => `${x.texto} ${x.rotulo}`)).toEqual(["120 embaladas", "7 caninho", "12 cabeçote"]);
    expect(ladrilhos(p.tes.ladrilhos)).toEqual(["Reprovadas 19", "Perda 13,7%", "Embaladas 120", "Pacotes 12"]);
  });
});

describe("Filtro e vazio (CA6)", () => {
  it("3 m: só quem montou 3 m, a mesa de 2 m esmaecida; vagas não mudam", () => {
    const p = paineisDoAgora(agoraDeExemplo(), 3);
    expect(p.mon.operadoras.map((o) => [o.nome, o.total])).toEqual([
      ["Maiara", 54],
      ["Maria", 39],
      ["Helena", 21],
      ["Daniel", 3],
    ]);
    expect(p.mon.mesas.map((m) => m.esmaecida)).toEqual([true, false, false, false, false, false]);
    expect(ladrilhos(p.mon.ladrilhos)).toEqual(["Área 175,5 m²", "Operadoras 4"]);
  });

  it("2 m: Injetora e Teste sem a medida mostram 'Sem 2 m hoje'", () => {
    const p = paineisDoAgora(agoraDeExemplo(), 2);
    expect(p.inj.vazio).toBe("Sem 2 m hoje");
    expect(p.inj.etiqueta).toBeNull();
    expect(p.tes.vazio).toBe("Sem 2 m hoje");
    expect(p.mon.vazio).toBeNull();
    expect(p.mon.operadoras.map((o) => o.nome)).toEqual(["Helena"]);
  });

  it("sem registro no dia: os três 'Sem produção hoje', sem etiqueta (com ou sem filtro)", () => {
    for (const filtro of [null, 3]) {
      const p = paineisDoAgora(agoraSemProducao(), filtro);
      expect([p.inj.vazio, p.mon.vazio, p.tes.vazio]).toEqual(["Sem produção hoje", "Sem produção hoje", "Sem produção hoje"]);
      expect(p.inj.etiqueta).toBeNull();
    }
  });
});

describe("TEMPO da Injetora", () => {
  it("2h33 ativa e 0 parada às 09:49:57 (primeiro registro 07:16:30); pausa não planejada vira parada", () => {
    const dados = agoraDeExemplo();
    const agora = new Date(AGORA_EXEMPLO).getTime();
    expect(tempoDaInjetora(dados, agora)).toEqual({ ativoMin: 153, paradoMin: 0 });
    dados.detalhe.pausasInjetora = [
      { inicio: "2026-11-10T11:00:00.000Z", fim: "2026-11-10T11:12:00.000Z", planejada: false },
      { inicio: "2026-11-10T12:00:00.000Z", fim: "2026-11-10T12:15:00.000Z", planejada: true },
    ];
    expect(tempoDaInjetora(dados, agora)).toEqual({ ativoMin: 126, paradoMin: 12 });
    expect(tempoDaInjetora(agoraSemProducao(), agora)).toBeNull();
  });
});
