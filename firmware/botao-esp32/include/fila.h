// Fila circular dos apertos ainda não confirmados pelo servidor, sem nada do Arduino. Fica só na memória:
// queda de energia perde o que não foi enviado. Cheia, descarta o aperto mais antigo.
// Quem usa protege o acesso (duas tarefas mexem nela).
#pragma once
#include <stddef.h>
#include <stdint.h>

struct Aperto {
  uint32_t seq;
  // Relógio do ESP32 (ms desde que ligou) no começo do aperto.
  uint64_t momentoMs;
  // Tempo desde o aperto anterior desta ligação; vale só com temAnterior.
  uint32_t desdeAnteriorMs;
  bool temAnterior;
};

template <size_t N>
class Fila {
 public:
  // Devolve true se precisou descartar o mais antigo.
  bool entrar(const Aperto &a) {
    bool descartou = false;
    if (quantidade_ == N) {
      inicio_ = (inicio_ + 1) % N;
      quantidade_--;
      descartou = true;
    }
    itens_[(inicio_ + quantidade_) % N] = a;
    quantidade_++;
    return descartou;
  }

  // Copia até `max` apertos, do mais antigo para o mais novo, sem tirar da fila.
  size_t copiar(Aperto *destino, size_t max) const {
    size_t n = quantidade_ < max ? quantidade_ : max;
    for (size_t i = 0; i < n; i++) destino[i] = itens_[(inicio_ + i) % N];
    return n;
  }

  // Tira do começo tudo até o `seq` confirmado (o que já foi descartado por falta de espaço não atrapalha).
  void tirarAte(uint32_t seq) {
    while (quantidade_ > 0 && itens_[inicio_].seq <= seq) {
      inicio_ = (inicio_ + 1) % N;
      quantidade_--;
    }
  }

  size_t quantidade() const { return quantidade_; }

 private:
  Aperto itens_[N];
  size_t inicio_ = 0;
  size_t quantidade_ = 0;
};
