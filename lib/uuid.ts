// Id novo (UUID v4) no aparelho, para o `idem` dos formulários. `crypto.randomUUID` só existe em contexto seguro
// (https ou localhost); aberto por `http://<ip da rede>`, o plano B monta o v4 com `crypto.getRandomValues`, que
// existe em qualquer página. Nunca uma constante: o servidor trata id repetido como "já gravado".

type Cripto = { getRandomValues: (a: Uint8Array<ArrayBuffer>) => Uint8Array; randomUUID?: () => string };

/** UUID v4 aleatório. */
export function novoUuid(c: Cripto = globalThis.crypto): string {
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; // versão 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
