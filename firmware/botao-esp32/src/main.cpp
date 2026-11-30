// Botão ESP32 de uma mesa da Montagem (SCRUM-90). Cada aperto vira um pulso em POST /api/pulsos; sem Wi-Fi
// ou sem resposta, os apertos ficam na memória e vão em lote, na ordem, quando a conexão volta.
//
// Duas tarefas: a do botão (lê o pino a cada 5 ms e cuida do LED) tem prioridade sobre o loop(), que fala com
// o servidor. Assim nenhum aperto se perde enquanto uma chamada demora.
#include <Arduino.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <esp_system.h>
#include <esp_timer.h>
#include <time.h>

#if !__has_include("config.h")
#error "Falta include/config.h: copie include/config.example.h para include/config.h e preencha."
#endif
#include "config.h"

#include "antirrepique.h"
#include "certificados.h"
#include "fila.h"
#include "protocolo.h"

static const char *VERSAO_DO_FIRMWARE = "1.0.0";

static const size_t TAMANHO_DA_FILA = 500;
static const size_t APERTOS_POR_ENVIO = 25;
static const uint64_t HEARTBEAT_MS = 30000;
static const uint64_t HEARTBEAT_ATRASADO_MS = 10000;
static const uint64_t ESPERA_TOKEN_RECUSADO_MS = 60000;
static const uint64_t ESPERA_MAXIMA_MS = 5000;
static const uint64_t REFAZER_WIFI_MS = 15000;
static const int TEMPO_PARA_CONECTAR_MS = 10000;
static const int TEMPO_DA_RESPOSTA_MS = 15000;

static uint64_t agoraMs() { return static_cast<uint64_t>(esp_timer_get_time() / 1000); }

// --- apertos (as duas tarefas mexem: sempre com a trava) ----------------------

static portMUX_TYPE trava = portMUX_INITIALIZER_UNLOCKED;
static Fila<TAMANHO_DA_FILA> fila;
static uint32_t bootId = 0;
static uint32_t proximoSeq = 1;

// --- estado mostrado no LED ---------------------------------------------------

static volatile bool servidorOk = false;    // a última chamada deu certo e o Wi-Fi está no ar
static volatile bool tokenRecusado = false;
static volatile bool filaTransbordou = false;
static volatile uint32_t piscarApertoAte = 0;

static size_t apertosGuardados() {
  portENTER_CRITICAL(&trava);
  size_t n = fila.quantidade();
  portEXIT_CRITICAL(&trava);
  return n;
}

// O desenho do LED no instante `t`; a ordem dos `if` é a prioridade (README.md, "O que o LED diz").
static bool ledAceso(uint32_t t) {
  if (t < piscarApertoAte) return ((piscarApertoAte - t) / 80) % 2 == 0 ? !servidorOk : servidorOk;
  if (tokenRecusado) return (t / 100) % 2 == 0;  // pisca bem rápido
  if (filaTransbordou) {                         // três piscadas e pausa
    uint32_t f = t % 2000;
    return f < 900 && (f / 150) % 2 == 0;
  }
  if (apertosGuardados() > 0) {                  // há aperto por enviar: duas piscadas e pausa
    uint32_t f = t % 1500;
    return f < 100 || (f >= 250 && f < 350);
  }
  if (servidorOk) return true;                   // pronto e sem nada guardado: aceso
  return (t / 500) % 2 == 0;                     // conectando: pisca devagar
}

static void tarefaBotao(void *) {
  Antirrepique antirrepique;
  for (;;) {
    const uint64_t agora = agoraMs();
    const bool apertado = digitalRead(PINO_BOTAO) == LOW;
    if (antirrepique.ler(apertado, agora)) {
      Aperto a;
      a.momentoMs = antirrepique.momento();
      a.temAnterior = antirrepique.temAnterior();
      const uint64_t desde = antirrepique.desdeAnterior();
      a.desdeAnteriorMs = desde > 0x7fffffffULL ? 0x7fffffffUL : static_cast<uint32_t>(desde);
      portENTER_CRITICAL(&trava);
      a.seq = proximoSeq++;
      const bool descartou = fila.entrar(a);
      const size_t guardados = fila.quantidade();
      portEXIT_CRITICAL(&trava);
      if (descartou) filaTransbordou = true;
      piscarApertoAte = millis() + 320;
      Serial.printf("[botao] aperto %lu registrado (na fila: %u)%s\n", static_cast<unsigned long>(a.seq),
                    static_cast<unsigned>(guardados), descartou ? " - FILA CHEIA, o mais antigo foi descartado" : "");
    }
    digitalWrite(PINO_LED, ledAceso(millis()) ? LED_ACESO : !LED_ACESO);
    vTaskDelay(pdMS_TO_TICKS(5));
  }
}

// --- rede -----------------------------------------------------------------------

static WiFiClient tcp;
static WiFiClientSecure tls;
static HTTPClient http;
static WiFiClient *cliente = &tcp;
static String host;
static uint16_t porta = 80;
static bool usaTls = false;
static bool enderecoValido = false;

// "https://nome:porta" -> host, porta e TLS. O certificado é sempre conferido; http:// só para teste na rede local.
static bool lerEndereco() {
  String url = SERVIDOR_URL;
  url.trim();
  if (url.startsWith("https://")) {
    usaTls = true;
    porta = 443;
    url = url.substring(8);
  } else if (url.startsWith("http://")) {
    usaTls = false;
    porta = 80;
    url = url.substring(7);
  } else {
    return false;
  }
  const int barra = url.indexOf('/');
  if (barra >= 0) url = url.substring(0, barra);
  const int dois = url.indexOf(':');
  if (dois >= 0) {
    porta = static_cast<uint16_t>(url.substring(dois + 1).toInt());
    url = url.substring(0, dois);
  }
  host = url;
  return host.length() > 0 && porta > 0;
}

static bool conectar() {
  if (cliente->connected()) return true;
  cliente->stop();
  const bool ok = usaTls ? tls.connect(host.c_str(), porta, TEMPO_PARA_CONECTAR_MS)
                         : tcp.connect(host.c_str(), porta, TEMPO_PARA_CONECTAR_MS);
  if (!ok) {
    char erro[128] = "";
    if (usaTls) tls.lastError(erro, sizeof(erro));
    Serial.printf("[rede] sem conexao com %s:%u %s\n", host.c_str(), porta, erro);
  }
  return ok;
}

// Uma chamada POST. `montar` escreve o corpo já com a conexão aberta, para o atraso de cada aperto não
// incluir o tempo de conectar. Devolve o status HTTP (negativo = falha de rede).
template <typename Montar>
static int postar(const char *caminho, Montar montar, String &resposta) {
  // Uma conexão reaproveitada pode ter sido fechada pelo servidor: tenta de novo uma vez numa nova.
  for (int tentativa = 0; tentativa < 2; tentativa++) {
    const bool reaproveitada = cliente->connected();
    if (!conectar()) return -1;
    http.begin(*cliente, host, porta, caminho, usaTls);
    http.setReuse(true);
    http.setTimeout(TEMPO_DA_RESPOSTA_MS);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("Authorization", String("Bearer ") + TOKEN_DO_BOTAO);
    if (strlen(VERCEL_BYPASS) > 0) http.addHeader("x-vercel-protection-bypass", VERCEL_BYPASS);
    const int status = http.POST(String(montar()));
    resposta = status > 0 ? http.getString() : String();
    http.end();
    if (status > 0) return status;
    Serial.printf("[rede] falha no envio: %s\n", HTTPClient::errorToString(status).c_str());
    cliente->stop();
    if (!reaproveitada) return status;
  }
  return -1;
}

static uint64_t proximoEnvio = 0;
static uint64_t proximoHeartbeat = 0;
static uint64_t esperaDoErro = 0;
// Depois de um 401: nada é enviado antes disto.
static uint64_t liberadoEm = 0;

// O que fazer com uma resposta que não é 200. Devolve quanto esperar antes da próxima tentativa.
static uint64_t tratarErro(int status, const String &resposta) {
  servidorOk = false;
  if (status == 401) {
    tokenRecusado = true;
    liberadoEm = agoraMs() + ESPERA_TOKEN_RECUSADO_MS;
    if (resposta.indexOf("\"erro\"") >= 0) {
      Serial.printf("[erro] token recusado pelo sistema: %s\n", resposta.c_str());
      Serial.println("       Confira TOKEN_DO_BOTAO e se o botao esta ativo no Admin. Nova tentativa em 60 s.");
    } else {
      Serial.println("[erro] 401 que nao veio do sistema: Preview protegido pela Vercel? Preencha VERCEL_BYPASS.");
    }
    return ESPERA_TOKEN_RECUSADO_MS;
  }
  if (status == 400) {
    Serial.printf("[erro] o sistema recusou o envio (400): %s. Nova tentativa em 60 s.\n", resposta.c_str());
    return 60000;
  }
  if (status == 503) {
    Serial.println("[erro] o sistema esta sem o ESP32_PULSO_SEGREDO (503). Nova tentativa em 30 s.");
    return 30000;
  }
  if (status == 404 || (status >= 300 && status < 400)) {
    Serial.printf("[erro] status %d: confira SERVIDOR_URL (e se esta versao do sistema tem /api/pulsos).\n", status);
    return 30000;
  }
  if (status > 0) Serial.printf("[erro] o sistema respondeu %d. Tentando de novo.\n", status);
  // Rede ou servidor fora: 1, 2, 4 e no máximo 5 s.
  esperaDoErro = esperaDoErro == 0 ? 1000 : esperaDoErro * 2;
  if (esperaDoErro > ESPERA_MAXIMA_MS) esperaDoErro = ESPERA_MAXIMA_MS;
  return esperaDoErro;
}

static void deuCerto() {
  servidorOk = true;
  tokenRecusado = false;
  liberadoEm = 0;
  esperaDoErro = 0;
}

static void enviarApertos() {
  static Aperto lote[APERTOS_POR_ENVIO];
  static char corpo[APERTOS_POR_ENVIO * BYTES_POR_APERTO + 3];
  portENTER_CRITICAL(&trava);
  const size_t n = fila.copiar(lote, APERTOS_POR_ENVIO);
  portEXIT_CRITICAL(&trava);
  if (n == 0) return;

  String resposta;
  const int status = postar(
      "/api/pulsos",
      [&]() {
        montarCorpo(corpo, sizeof(corpo), bootId, lote, n, agoraMs());
        return corpo;
      },
      resposta);

  if (status != 200) {
    proximoEnvio = agoraMs() + tratarErro(status, resposta);
    return;
  }
  deuCerto();
  portENTER_CRITICAL(&trava);
  fila.tirarAte(lote[n - 1].seq);
  const size_t restam = fila.quantidade();
  portEXIT_CRITICAL(&trava);
  if (restam == 0) filaTransbordou = false;
  proximoEnvio = 0;
  Serial.printf("[envio] %u aperto(s) aceito(s), restam %u: %s\n", static_cast<unsigned>(n),
                static_cast<unsigned>(restam), resposta.c_str());
  if (resposta.indexOf("mesa_pendente") >= 0) {
    Serial.println("[aviso] mesa pendente: o botao nao tem mesa, ou a mesa esta sem operadora ou sem tamanho. Nao contou.");
  }
}

static void enviarHeartbeat() {
  static char corpo[96];
  String resposta;
  const int status = postar(
      "/api/pulsos/heartbeat",
      [&]() {
        snprintf(corpo, sizeof(corpo), "{\"firmware\":\"%s\",\"rssi\":%d}", VERSAO_DO_FIRMWARE,
                 static_cast<int>(WiFi.RSSI()));
        return corpo;
      },
      resposta);
  if (status != 200) {
    proximoHeartbeat = agoraMs() + tratarErro(status, resposta);
    return;
  }
  deuCerto();
  proximoHeartbeat = agoraMs() + HEARTBEAT_MS;
  Serial.printf("[vida] ok (sinal %d dBm): %s\n", static_cast<int>(WiFi.RSSI()), resposta.c_str());
}

static bool wifiNoAr = false;
static uint64_t tentouWifiEm = 0;

static void cuidarDoWifi() {
  const bool conectado = WiFi.status() == WL_CONNECTED;
  if (conectado && !wifiNoAr) {
    wifiNoAr = true;
    Serial.printf("[wifi] conectado: IP %s, sinal %d dBm\n", WiFi.localIP().toString().c_str(),
                  static_cast<int>(WiFi.RSSI()));
    // Hora certa para conferir a validade do certificado; os pulsos não dependem dela.
    configTime(0, 0, "pool.ntp.org", "time.google.com");
    // Voltou a rede: manda já o que estava guardado.
    esperaDoErro = 0;
    proximoEnvio = 0;
    proximoHeartbeat = 0;
  } else if (!conectado) {
    if (wifiNoAr) {
      wifiNoAr = false;
      servidorOk = false;
      cliente->stop();
      Serial.println("[wifi] sem conexao; os apertos ficam guardados");
      tentouWifiEm = agoraMs();
    }
    if (agoraMs() - tentouWifiEm >= REFAZER_WIFI_MS) {
      tentouWifiEm = agoraMs();
      Serial.printf("[wifi] tentando conectar em \"%s\"...\n", WIFI_NOME);
      WiFi.disconnect();
      WiFi.begin(WIFI_NOME, WIFI_SENHA);
    }
  }
}

void setup() {
  Serial.begin(115200);
  delay(200);
  pinMode(PINO_BOTAO, INPUT_PULLUP);
  pinMode(PINO_LED, OUTPUT);

  Serial.printf("\nAquaPulse - botao da mesa - firmware %s\n", VERSAO_DO_FIRMWARE);
  enderecoValido = lerEndereco();
  if (usaTls) {
    tls.setCACert(CERTIFICADOS_RAIZ);
    tls.setHandshakeTimeout(TEMPO_PARA_CONECTAR_MS / 1000);
    cliente = &tls;
  }

  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  // Sem economia de energia no rádio: o pulso sai na hora.
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_NOME, WIFI_SENHA);
  tentouWifiEm = agoraMs();

  // Sorteado depois de ligar o rádio, que é quando o gerador do ESP32 é aleatório de verdade: o servidor usa
  // (ligação, sequência) para reconhecer um pulso repetido.
  bootId = esp_random();
  Serial.printf("[ligado] numero desta ligacao: %lu; botao no pino %d; servidor %s\n",
                static_cast<unsigned long>(bootId), PINO_BOTAO, SERVIDOR_URL);
  if (!enderecoValido) Serial.println("[erro] SERVIDOR_URL tem que comecar com https:// (ou http:// em teste local).");

  xTaskCreatePinnedToCore(tarefaBotao, "botao", 4096, nullptr, 3, nullptr, 1);
}

void loop() {
  cuidarDoWifi();
  const uint64_t agora = agoraMs();
  if (wifiNoAr && enderecoValido && agora >= liberadoEm) {
    const bool temAperto = apertosGuardados() > 0 && agora >= proximoEnvio;
    // O aperto passa na frente do sinal de vida, a menos que este já esteja bem atrasado.
    const bool horaDoSinal = agora >= proximoHeartbeat;
    if (horaDoSinal && (!temAperto || agora >= proximoHeartbeat + HEARTBEAT_ATRASADO_MS)) {
      enviarHeartbeat();
    } else if (temAperto) {
      enviarApertos();
    }
  }
  delay(10);
}
