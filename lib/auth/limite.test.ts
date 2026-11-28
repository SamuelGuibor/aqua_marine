import { describe, expect, it } from "vitest";
import { bloqueadoAte, chaveDoEndereco, estaBloqueado, LIMITES, type Tentativa } from "./limite";

const T0 = new Date("2026-11-28T12:00:00Z").getTime();
const em = (min: number) => new Date(T0 + min * 60_000);
const erro = (min: number): Tentativa => ({ sucesso: false, ocorridoEm: em(min) });
const acerto = (min: number): Tentativa => ({ sucesso: true, ocorridoEm: em(min) });

describe("limite de login (5 erros em 15 min bloqueiam por 15 min)", () => {
  const login = LIMITES.login;

  it("4 erros não bloqueiam; o 5º bloqueia", () => {
    const quatro = [erro(0), erro(1), erro(2), erro(3)];
    expect(bloqueadoAte(quatro, login)).toBeNull();
    expect(estaBloqueado([...quatro, erro(4)], login, em(4.5))).toBe(true);
  });

  it("o bloqueio vale 15 min a partir do erro que fechou a conta", () => {
    const cinco = [erro(0), erro(1), erro(2), erro(3), erro(4)];
    expect(bloqueadoAte(cinco, login)).toEqual(em(19));
    expect(estaBloqueado(cinco, login, em(18.9))).toBe(true);
    expect(estaBloqueado(cinco, login, em(19))).toBe(false);
  });

  it("erros espalhados por mais de 15 min não bloqueiam", () => {
    const espalhados = [erro(0), erro(5), erro(10), erro(14), erro(16)];
    expect(bloqueadoAte(espalhados, login)).toBeNull();
  });

  it("um acerto zera a sequência", () => {
    const comAcerto = [erro(0), erro(1), erro(2), acerto(3), erro(4), erro(5)];
    expect(estaBloqueado(comAcerto, login, em(5.5))).toBe(false);
  });

  it("a ordem de chegada não importa", () => {
    const fora = [erro(4), erro(0), erro(3), erro(1), erro(2)];
    expect(bloqueadoAte(fora, login)).toEqual(em(19));
  });

  it("insistir durante o bloqueio estende o bloqueio", () => {
    const insistindo = [erro(0), erro(1), erro(2), erro(3), erro(4), erro(10)];
    expect(bloqueadoAte(insistindo, login)).toEqual(em(25));
  });
});

describe("limite de vínculo (10 erros)", () => {
  it("9 erros não bloqueiam; o 10º bloqueia", () => {
    const nove = Array.from({ length: 9 }, (_, i) => erro(i));
    expect(estaBloqueado(nove, LIMITES.vinculo, em(9))).toBe(false);
    expect(estaBloqueado([...nove, erro(9)], LIMITES.vinculo, em(9.5))).toBe(true);
  });
});

it("a chave é o IP; sem IP todos caem na mesma", () => {
  expect(chaveDoEndereco(" 200.1.2.3 ")).toBe("200.1.2.3");
  expect(chaveDoEndereco(null)).toBe("sem-ip");
  expect(chaveDoEndereco("")).toBe("sem-ip");
});
