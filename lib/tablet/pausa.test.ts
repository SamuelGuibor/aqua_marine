// A pausa no aparelho (SCRUM-60 e 61): quando o aviso abre, textos do aviso e o otimista das operações de pausa.
import { describe, expect, it } from "vitest";

import { estadoDeExemplo, hora, idExemplo, registro } from "../exemplos/estado-setor";
import { MEDIDA } from "../exemplos/estado-setor";
import type { ItemFila } from "../validacao/sync";
import { aplicarPendentes } from "./otimista";
import {
  ESCOLHA_VAZIA,
  escolhaCompleta,
  pausaNoAparelho,
  resumoDaEscolha,
  subtituloDoAviso,
  tituloDoAviso,
} from "./pausa";

const LOTE = idExemplo(1);
const base = (ultimo: string | null, extra: Partial<Parameters<typeof estadoDeExemplo>[0]> = {}) =>
  estadoDeExemplo({
    setorId: "inj",
    agora: hora("15:36"),
    situacao: "rodando",
    primeiroEm: ultimo ? hora("07:22") : null,
    lote: { id: LOTE, medidaId: MEDIDA.m3, sequencia: 1, abertoEm: hora("07:22"), linhas: [] },
    ultimos: ultimo ? [registro(1, { tipo: "inj_boa2", medidaId: MEDIDA.m3, loteId: LOTE, ocorridoEm: hora(ultimo) })] : [],
    ...extra,
  });
const em = (hhmm: string) => Date.parse(hora(hhmm));

const item = (tipo: ItemFila["tipo"], dados: unknown, ocorridoEm: string): ItemFila =>
  ({ id: idExemplo(999), seq: 1, setor: "inj", tipo, dados, ocorridoEm }) as ItemFila;

describe("pausaNoAparelho (CA1 e CA2 do SCRUM-60)", () => {
  it("depois das 19h o aviso de parada não abre mais", () => {
    const e = base("18:40");
    expect(pausaNoAparelho(e, em("18:55")).tipo).toBe("parado_sem_motivo");
    expect(pausaNoAparelho(e, em("19:00")).tipo).toBe("rodando");
    expect(pausaNoAparelho(e, em("20:30")).tipo).toBe("rodando");
  });

  it("Injetora: 9 min sem contar = rodando; 10 min = parado sem motivo desde o último toque", () => {
    const e = base("15:24");
    expect(pausaNoAparelho(e, em("15:33")).tipo).toBe("rodando");
    expect(pausaNoAparelho(e, em("15:34"))).toEqual({
      tipo: "parado_sem_motivo",
      desde: hora("15:24"),
      avisoEm: hora("15:34"),
      minutosLimite: 10,
    });
  });

  it("não abre sem registro hoje, com o dia fechado ou com pausa aberta", () => {
    expect(pausaNoAparelho(base(null), em("15:36")).tipo).toBe("sem_producao");
    expect(pausaNoAparelho(base("15:00", { fechadaEm: hora("15:10"), situacao: "fechado" }), em("15:36")).tipo).toBe("fechado");
    const pausado = base("15:00", {
      situacao: "pausado",
      parada: { tipo: "pausado", id: idExemplo(5), categoria: "Outro", motivo: null, desde: hora("15:10"), planejada: false },
    });
    expect(pausaNoAparelho(pausado, em("15:36"))).toEqual({ tipo: "pausado", id: idExemplo(5), texto: "Outro", desde: hora("15:10") });
  });

  it("um toque neste aparelho encerra a pausa e reinicia a contagem na hora", () => {
    const pausado = base("15:00", {
      situacao: "pausado",
      parada: { tipo: "pausado", id: idExemplo(5), categoria: "Manutenção", motivo: "Molde", desde: hora("15:10"), planejada: false },
    });
    expect(pausaNoAparelho(pausado, em("15:30"), em("15:29")).tipo).toBe("rodando");
    expect(pausaNoAparelho(base("15:00"), em("15:30"), em("15:25")).tipo).toBe("rodando");
  });
});

describe("textos do aviso", () => {
  it("título e subtítulo nos dois modos e nos três setores", () => {
    expect(tituloDoAviso("inj", "auto", 12)).toBe("A Injetora está parada há 12 min");
    expect(tituloDoAviso("tes", "auto", 16)).toBe("O Teste & Embalagem está parado há 16 min");
    expect(tituloDoAviso("mon", "manual", 0)).toBe("Pausar a Montagem");
    expect(tituloDoAviso("tes", "manual", 0)).toBe("Pausar o Teste & Embalagem");
    expect(subtituloDoAviso("auto", "15:24", 10)).toBe(
      "Nada registrado desde 15:24 (o aviso vem depois de 10 min sem contar). Diga o motivo para o RH.",
    );
    expect(subtituloDoAviso("manual", "15:36", 10)).toBe("A pausa começa agora, às 15:36. Escolha o motivo.");
  });

  it("o resumo passa pelas três frases e o Registrar só habilita completo (CA4)", () => {
    const cats = base("15:00").config.pausas;
    const man = cats.find((c) => c.id === "manutencao")!;
    const molde = man.motivos.find((m) => m.nome === "Molde")!;
    expect(resumoDaEscolha(cats, ESCOLHA_VAZIA)).toBe("Escolha por que parou");
    const soCat = { ...ESCOLHA_VAZIA, categoriaId: "manutencao" };
    expect(resumoDaEscolha(cats, soCat)).toBe("Falta escolher: qual manutenção");
    expect(escolhaCompleta(cats, soCat)).toBe(false);
    const completa = { ...soCat, motivoId: molde.id };
    expect(resumoDaEscolha(cats, completa)).toBe("Vai registrar: Manutenção › Molde");
    expect(escolhaCompleta(cats, completa)).toBe(true);
    const outro = { ...ESCOLHA_VAZIA, categoriaId: "outro" };
    // SCRUM-101: em "Outro" a descrição é obrigatória (só espaços não conta).
    expect(resumoDaEscolha(cats, outro)).toBe("Falta escrever o que aconteceu");
    expect(escolhaCompleta(cats, outro)).toBe(false);
    expect(escolhaCompleta(cats, { ...outro, descricao: "   " })).toBe(false);
    const outroEscrito = { ...outro, descricao: "Faltou luz" };
    expect(resumoDaEscolha(cats, outroEscrito)).toBe("Vai registrar: Outro");
    expect(escolhaCompleta(cats, outroEscrito)).toBe(true);
  });
});

describe("otimista das pausas", () => {
  it("pausa.iniciar do aviso fica pausada desde a última atividade; Retomar volta a rodar", () => {
    const e = base("15:24");
    const molde = e.config.pausas[0].motivos.find((m) => m.nome === "Molde")!;
    const pausado = aplicarPendentes(e, [
      {
        item: item(
          "pausa.iniciar",
          { pausaId: idExemplo(7), origem: "aviso_respondido", categoriaId: "manutencao", motivoId: molde.id },
          hora("15:36"),
        ),
        versaoAplicada: null,
      },
    ]);
    expect(pausado.situacao).toBe("pausado");
    expect(pausado.parada).toMatchObject({ id: idExemplo(7), categoria: "Manutenção", motivo: "Molde", desde: hora("15:24") });

    const retomado = aplicarPendentes(pausado, [
      { item: item("pausa.encerrar", { pausaId: idExemplo(7) }, hora("15:40")), versaoAplicada: null },
    ]);
    expect(retomado.situacao).toBe("rodando");
    expect(retomado.parada).toBeNull();
    expect(pausaNoAparelho(retomado, em("15:49")).tipo).toBe("rodando");
    expect(pausaNoAparelho(retomado, em("15:50")).tipo).toBe("parado_sem_motivo");
  });

  it("Não parou reinicia a contagem; um +1 com pausa aberta tira a pausa", () => {
    const dispensado = aplicarPendentes(base("15:24"), [
      { item: item("aviso.dispensar", { avisoId: idExemplo(8), avisoEm: hora("15:34") }, hora("15:36")), versaoAplicada: null },
    ]);
    expect(pausaNoAparelho(dispensado, em("15:45")).tipo).toBe("rodando");

    const pausado = base("15:00", {
      situacao: "pausado",
      parada: { tipo: "pausado", id: idExemplo(5), categoria: "Outro", motivo: null, desde: hora("15:10"), planejada: false },
    });
    const contou = aplicarPendentes(pausado, [
      {
        item: item(
          "registro",
          { registroId: idExemplo(9), tipoRegistro: "inj_boa2", quantidade: 1, natureza: "toque", medidaId: MEDIDA.m3 },
          hora("15:20"),
        ),
        versaoAplicada: null,
      },
    ]);
    expect(contou.situacao).toBe("rodando");
    expect(contou.parada).toBeNull();
  });
});
