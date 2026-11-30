// Fila circular dos apertos ainda não confirmados pelo servidor, sem nada do Arduino. Fica só na memória:
// queda de energia perde o que não foi enviado. Cheia, descarta o aperto mais antigo.
// Quem usa protege o acesso (duas tarefas mexem nela).
#pragma once
#include <stddef.h>
#include <stdint.h>

struct Aperto {
  // Qual botão da placa (posição na lista do config.h): cada um tem o seu token e a sua mesa.
  uint8_t botao;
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

  // Copia até `max` apertos de um botão, do mais antigo para o mais novo, sem tirar da fila.
  size_t copiarDe(uint8_t botao, Aperto *destino, size_t max) const {
    size_t n = 0;
    for (size_t i = 0; i < quantidade_ && n < max; i++) {
      const Aperto &a = itens_[(inicio_ + i) % N];
      if (a.botao == botao) destino[n++] = a;
    }
    return n;
  }

  // Tira os apertos de um botão até o `seq` confirmado; os dos outros botões ficam, na mesma ordem.
  void tirarDe(uint8_t botao, uint32_t seq) {
    size_t ficam = 0;
    for (size_t i = 0; i < quantidade_; i++) {
      const Aperto a = itens_[(inicio_ + i) % N];
      if (a.botao == botao && a.seq <= seq) continue;
      itens_[(inicio_ + ficam) % N] = a;
      ficam++;
    }
    quantidade_ = ficam;
  }

  size_t quantidadeDe(uint8_t botao) const {
    size_t n = 0;
    for (size_t i = 0; i < quantidade_; i++) {
      if (itens_[(inicio_ + i) % N].botao == botao) n++;
    }
    return n;
  }

  size_t quantidade() const { return quantidade_; }

 private:
  Aperto itens_[N];
  size_t inicio_ = 0;
  size_t quantidade_ = 0;
};
