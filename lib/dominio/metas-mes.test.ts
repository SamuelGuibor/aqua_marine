import { describe, expect, it } from "vitest";

import { contaDoSetor, diasUteisPassados, minimoDiasUteis } from "./metas-mes";

describe("contaDoSetor (SCRUM-51 CA4)", () => {
  const base = { metaDia: 270, somaPassados: 270 * 6, diasUteis: 21, decorridos: 6, feitoAteOntem: 1504, hoje: 76 };

  it("270 por dia em 21 dias úteis: meta 5.670, faltam 4.166 e precisa 278 por dia", () => {
    const c = contaDoSetor(base);
    expect(c.metaMes).toBe(5670);
    expect(c.restantes).toBe(15);
    expect(c.faltam).toBe(4166);
    expect(c.precisaDia).toBe(278);
    expect(c.pctHoje).toBe(28);
    expect(c.pctMes).toBe(27);
  });

  it("meta que mudou no meio do mês: os dias passados ficam com a meta da época", () => {
    const c = contaDoSetor({ ...base, metaDia: 300 });
    expect(c.metaMes).toBe(270 * 6 + 300 * 15);
  });

  it("meta batida trava a barra em 100% e faltam 0; sem dias restantes não há 'precisa por dia'", () => {
    const batida = contaDoSetor({ ...base, feitoAteOntem: 9000, hoje: 400 });
    expect(batida.faltam).toBe(0);
    expect(batida.barraMes).toBe(100);
    expect(batida.barraHoje).toBe(100);
    const sem = contaDoSetor({ ...base, decorridos: 21 });
    expect(sem.restantes).toBe(0);
    expect(sem.precisaDia).toBeNull();
  });
});

describe("dias úteis", () => {
  it("o mínimo é dias passados + 1 e nunca passa de 31", () => {
    expect(minimoDiasUteis(6)).toBe(7);
    expect(minimoDiasUteis(31)).toBe(31);
  });

  it("lista só segunda a sexta antes de hoje (10/11/2026 é terça: 6 dias úteis passados)", () => {
    const dias = diasUteisPassados(2026, 11, "2026-11-10");
    expect(dias).toHaveLength(6);
    expect(dias[0]).toBe("2026-11-02");
    expect(dias.at(-1)).toBe("2026-11-09");
  });
});
