// Antirrepique (debounce) do botão, sem nada do Arduino.
// Um aperto = o pino firme em "apertado" depois de ter estado firme em "solto", a pelo menos 300 ms do
// aperto aceito anterior. Exigir que solte impede que o botão travado, ou o repique ao soltar depois de
// segurar, conte de novo.
#pragma once
#include <stdint.h>

class Antirrepique {
 public:
  // Tempo sem oscilar para a leitura valer.
  static const uint64_t FIRME_MS = 20;
  // Toques a menos disto um do outro contam como um só.
  static const uint64_t INTERVALO_MS = 300;

  // Chame a cada poucos ms com a leitura crua. Devolve true quando um aperto novo vale.
  bool ler(bool apertado, uint64_t agoraMs) {
    if (!iniciado_) {
      // Botão já apertado ao ligar não conta.
      iniciado_ = true;
      cru_ = firme_ = apertado;
      mudouEm_ = agoraMs;
      return false;
    }
    if (apertado != cru_) {
      cru_ = apertado;
      mudouEm_ = agoraMs;
    }
    if (cru_ == firme_ || agoraMs - mudouEm_ < FIRME_MS) return false;
    firme_ = cru_;
    if (!firme_) return false;
    if (temAperto_ && mudouEm_ - momento_ < INTERVALO_MS) return false;
    desdeAnterior_ = temAperto_ ? mudouEm_ - momento_ : 0;
    temAnterior_ = temAperto_;
    temAperto_ = true;
    momento_ = mudouEm_;
    return true;
  }

  // Do último aperto aceito: quando começou e quanto tempo depois do anterior.
  uint64_t momento() const { return momento_; }
  bool temAnterior() const { return temAnterior_; }
  uint64_t desdeAnterior() const { return desdeAnterior_; }

 private:
  bool iniciado_ = false;
  bool cru_ = false;
  bool firme_ = false;
  bool temAperto_ = false;
  bool temAnterior_ = false;
  uint64_t mudouEm_ = 0;
  uint64_t momento_ = 0;
  uint64_t desdeAnterior_ = 0;
};
