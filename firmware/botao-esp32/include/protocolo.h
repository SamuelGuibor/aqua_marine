// O corpo do POST /api/pulsos (lib/validacao/pulsos.ts no sistema), sem nada do Arduino:
//   [{"boot_id":N,"seq":N,"atraso_ms":N,"desde_anterior_ms":N}, ...]
// `atraso_ms` é calculado na hora de enviar: o servidor tira ele da hora de chegada para saber a hora do aperto.
#pragma once
#include <stdio.h>

#include "fila.h"

// Bytes de um item no pior caso, com folga.
static const size_t BYTES_POR_APERTO = 112;

// Escreve o corpo em `saida` (com `tamanho` >= n * BYTES_POR_APERTO + 3). Devolve o comprimento.
inline size_t montarCorpo(char *saida, size_t tamanho, uint32_t bootId, const Aperto *apertos, size_t n,
                          uint64_t agoraMs) {
  size_t usado = 0;
  saida[usado++] = '[';
  for (size_t i = 0; i < n && usado + BYTES_POR_APERTO + 2 < tamanho; i++) {
    const Aperto &a = apertos[i];
    const unsigned long long atraso = agoraMs > a.momentoMs ? agoraMs - a.momentoMs : 0;
    usado += snprintf(saida + usado, tamanho - usado, "%s{\"boot_id\":%lu,\"seq\":%lu,\"atraso_ms\":%llu",
                      i == 0 ? "" : ",", static_cast<unsigned long>(bootId), static_cast<unsigned long>(a.seq),
                      atraso);
    if (a.temAnterior) {
      usado += snprintf(saida + usado, tamanho - usado, ",\"desde_anterior_ms\":%lu",
                        static_cast<unsigned long>(a.desdeAnteriorMs));
    }
    saida[usado++] = '}';
  }
  saida[usado++] = ']';
  saida[usado] = '\0';
  return usado;
}
