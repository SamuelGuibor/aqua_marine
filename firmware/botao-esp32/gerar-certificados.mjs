// Gera include/certificados.h com os certificados raiz que o ESP32 usa para conferir o HTTPS, tirados da
// lista de raízes que vem com o Node (a mesma da Mozilla). Rode quando a Vercel trocar de autoridade:
//   node firmware/botao-esp32/gerar-certificados.mjs
// São certificados públicos: não há segredo aqui.
import { X509Certificate } from "node:crypto";
import { writeFileSync } from "node:fs";
import { rootCertificates } from "node:tls";

// *.vercel.app usa Google Trust Services (GTS); domínio próprio na Vercel usa Let's Encrypt (ISRG).
const RAIZES = ["GTS Root R1", "GTS Root R4", "ISRG Root X1", "ISRG Root X2"];

const blocos = RAIZES.map((nome) => {
  const achado = rootCertificates
    .map((pem) => new X509Certificate(pem))
    .find((c) => c.subject.split("\n").includes(`CN=${nome}`));
  if (!achado) throw new Error(`Raiz não encontrada no Node: ${nome}`);
  const linhas = achado.toString().trim().split("\n").map((l) => `    "${l}\\n"`).join("\n");
  return `    // ${nome} (vale até ${new Date(achado.validTo).toISOString().slice(0, 10)})\n${linhas}`;
});

writeFileSync(
  new URL("./include/certificados.h", import.meta.url),
  `// Gerado por gerar-certificados.mjs. Não edite à mão.
#pragma once

static const char CERTIFICADOS_RAIZ[] =
${blocos.join("\n")};
`,
);
console.log(`include/certificados.h: ${RAIZES.length} raízes.`);
