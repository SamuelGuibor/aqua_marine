// QR code do ID do tablet (SCRUM-41 CA3), em SVG, gerado no servidor com a biblioteca `qrcode`.
// O conteúdo é só o texto do ID: escanear no aparelho preenche o campo, não vincula sozinho.
// Só de servidor (página e galeria); o cliente recebe a marcação pronta.
import { toString as qrEmTexto } from "qrcode";

import { cores } from "@/lib/tema/tokens";

export function svgDoQr(codigo: string): Promise<string> {
  return qrEmTexto(codigo, {
    type: "svg",
    // A caixa branca de 132 px já é a margem; 2 módulos de folga para o leitor.
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: cores.fundo.DEFAULT, light: cores.texto.branco },
  });
}

/** Um SVG por tablet (`id` → marcação), para a troca de tablet no painel não ir ao servidor. */
export async function qrsDosTablets(tablets: readonly { id: string; codigo: string }[]): Promise<Record<string, string>> {
  const pares = await Promise.all(tablets.map(async (t) => [t.id, await svgDoQr(t.codigo)] as const));
  return Object.fromEntries(pares);
}
