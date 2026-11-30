// Descobre a fiação de uma caixa de botões já montada: em que pino cada botão entra e se "apertado" leva o
// pino para o nível BAIXO (botão ao GND) ou ALTO (botão ao 3V3).
//
// Só LÊ os pinos: nenhum é usado como saída, então não há como queimar a placa nem a fiação. Não usa Wi-Fi,
// não fala com o sistema e não guarda nada. Grave, abra o monitor e aperte um botão de cada vez:
//   node scripts/botao/preparar.mjs descobrir
#include <Arduino.h>

struct Pino {
  uint8_t numero;
  // Como está escrito na placa DevKit de 30 pinos (HW-463).
  const char *nome;
  // Os pinos 34 a 39 não têm resistor interno: só dá para ler o que a fiação põe neles.
  bool temResistorInterno;
};

// Fora da lista: 0 (botão BOOT), 1 e 3 (conversa com o computador) e 6 a 11 (memória da placa).
static const Pino PINOS[] = {
    {2, "D2", true},   {4, "D4", true},   {5, "D5", true},   {12, "D12", true}, {13, "D13", true},
    {14, "D14", true}, {15, "D15", true}, {16, "RX2", true}, {17, "TX2", true}, {18, "D18", true},
    {19, "D19", true}, {21, "D21", true}, {22, "D22", true}, {23, "D23", true}, {25, "D25", true},
    {26, "D26", true}, {27, "D27", true}, {32, "D32", true}, {33, "D33", true}, {34, "D34", false},
    {35, "D35", false}, {36, "VP", false}, {39, "VN", false},
};
static const size_t QUANTOS = sizeof(PINOS) / sizeof(PINOS[0]);

// Como o pino fica com o botão solto.
enum Repouso : uint8_t {
  NO_AR,         // nada segura o pino: sem resistor na fiação (ou pino sem uso)
  PUXADO_ALTO,   // resistor da fiação ao 3V3 (pull-up)
  PUXADO_BAIXO,  // resistor da fiação ao GND (pull-down)
  INSTAVEL,      // pino sem resistor interno e sem nada ligado: fica variando sozinho
};

enum Situacao : uint8_t { SOLTO, APERTADO_BAIXO, APERTADO_ALTO };

struct Estado {
  Repouso repouso;
  Situacao cru;
  Situacao firme;
  uint32_t mudouEm;
  // O que foi descoberto: SOLTO = este pino ainda não foi visto apertado.
  Situacao achado;
  uint16_t apertos;
};

static Estado estados[QUANTOS];

static const uint32_t FIRME_MS = 30;
static const uint32_t ACOMODAR_US = 500;

// Lê o pino com o resistor interno para cima e depois para baixo: quem manda no pino aparece nas duas leituras.
static void lerComOsDoisResistores(uint8_t pino, bool &comAlto, bool &comBaixo) {
  pinMode(pino, INPUT_PULLUP);
  delayMicroseconds(ACOMODAR_US);
  comAlto = digitalRead(pino) == HIGH;
  pinMode(pino, INPUT_PULLDOWN);
  delayMicroseconds(ACOMODAR_US);
  comBaixo = digitalRead(pino) == HIGH;
}

static Repouso medirRepouso(const Pino &p) {
  int altos = 0, baixos = 0, noAr = 0;
  for (int i = 0; i < 40; i++) {
    if (p.temResistorInterno) {
      bool a, b;
      lerComOsDoisResistores(p.numero, a, b);
      if (a && b) altos++;
      else if (!a && !b) baixos++;
      else noAr++;
    } else {
      pinMode(p.numero, INPUT);
      if (digitalRead(p.numero) == HIGH) altos++;
      else baixos++;
    }
    delay(5);
  }
  if (!p.temResistorInterno) {
    if (baixos == 0) return PUXADO_ALTO;
    if (altos == 0) return PUXADO_BAIXO;
    return INSTAVEL;
  }
  if (noAr >= altos && noAr >= baixos) return NO_AR;
  return altos > baixos ? PUXADO_ALTO : PUXADO_BAIXO;
}

static Situacao lerSituacao(const Pino &p, Repouso repouso) {
  if (repouso == NO_AR) {
    bool a, b;
    lerComOsDoisResistores(p.numero, a, b);
    if (!a && !b) return APERTADO_BAIXO;
    if (a && b) return APERTADO_ALTO;
    return SOLTO;
  }
  const bool alto = digitalRead(p.numero) == HIGH;
  if (repouso == PUXADO_ALTO) return alto ? SOLTO : APERTADO_BAIXO;
  return alto ? APERTADO_ALTO : SOLTO;
}

static const char *textoDoRepouso(Repouso r) {
  switch (r) {
    case NO_AR: return "sem resistor na fiacao";
    case PUXADO_ALTO: return "resistor da fiacao ao 3V3";
    case PUXADO_BAIXO: return "resistor da fiacao ao GND";
    default: return "instavel";
  }
}

static void mostrarResumo() {
  Serial.println();
  Serial.println("---------- O QUE JA FOI DESCOBERTO ----------");
  int achados = 0;
  for (size_t i = 0; i < QUANTOS; i++) {
    const Estado &e = estados[i];
    if (e.achado == SOLTO) continue;
    achados++;
    Serial.printf("  pino %2u (%-3s na placa): apertado = %s; %s; visto %u vez(es)\n", PINOS[i].numero,
                  PINOS[i].nome, e.achado == APERTADO_BAIXO ? "BAIXO (botao ao GND)" : "ALTO (botao ao 3V3)",
                  textoDoRepouso(e.repouso), e.apertos);
  }
  if (achados == 0) Serial.println("  nada ainda: aperte um botao.");
  Serial.printf("  total: %d pino(s) com botao\n", achados);
  Serial.println("----------------------------------------------");
  Serial.println();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println();
  Serial.println("AquaPulse - descobrir a fiacao dos botoes");
  Serial.println("Este programa so le os pinos. NAO aperte nada agora: medindo os pinos em repouso...");

  for (size_t i = 0; i < QUANTOS; i++) {
    Estado &e = estados[i];
    e.repouso = medirRepouso(PINOS[i]);
    e.cru = e.firme = SOLTO;
    e.mudouEm = millis();
    e.achado = SOLTO;
    e.apertos = 0;
    // Pinos com resistor na fiação são lidos sem o interno; os "no ar" trocam de resistor a cada leitura.
    if (e.repouso == PUXADO_ALTO || e.repouso == PUXADO_BAIXO) pinMode(PINOS[i].numero, INPUT);
  }

  Serial.println();
  Serial.println("Pinos em repouso (com tudo solto):");
  for (size_t i = 0; i < QUANTOS; i++) {
    Serial.printf("  pino %2u (%-3s): %s%s\n", PINOS[i].numero, PINOS[i].nome, textoDoRepouso(estados[i].repouso),
                  estados[i].repouso == INSTAVEL ? " - ignorado" : "");
  }
  Serial.println();
  Serial.println("Pronto. Aperte UM botao de cada vez, segure 1 segundo e solte. Anote qual mesa e cada um.");
  Serial.println("Se um botao nao fizer aparecer nada, anote tambem: o fio dele nao chega em pino nenhum.");
  Serial.println();
}

void loop() {
  static uint32_t ultimoAviso = 0;
  const uint32_t agora = millis();

  for (size_t i = 0; i < QUANTOS; i++) {
    Estado &e = estados[i];
    if (e.repouso == INSTAVEL) continue;
    const Situacao lida = lerSituacao(PINOS[i], e.repouso);
    if (lida != e.cru) {
      e.cru = lida;
      e.mudouEm = agora;
    }
    if (e.cru == e.firme || agora - e.mudouEm < FIRME_MS) continue;
    e.firme = e.cru;
    ultimoAviso = agora;
    if (e.firme == SOLTO) {
      Serial.printf("    solto:  pino %u (%s)\n", PINOS[i].numero, PINOS[i].nome);
      mostrarResumo();
      continue;
    }
    e.achado = e.firme;
    e.apertos++;
    Serial.printf(">>> APERTADO: pino %u (%s na placa) foi para %s\n", PINOS[i].numero, PINOS[i].nome,
                  e.firme == APERTADO_BAIXO ? "BAIXO" : "ALTO");
  }

  if (agora - ultimoAviso >= 15000) {
    ultimoAviso = agora;
    Serial.println("(esperando: aperte um botao)");
  }
  delay(2);
}
