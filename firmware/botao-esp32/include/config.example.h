// Configuração de um botão. COPIE este arquivo para include/config.h e preencha o config.h.
// O config.h fica fora do Git: nunca escreva senha nem token neste exemplo, em card ou em documento.
#pragma once

// Rede Wi-Fi (2,4 GHz; o ESP32 não enxerga rede só de 5 GHz). Sem tela de login (portal).
#define WIFI_NOME "nome-da-rede"
#define WIFI_SENHA "senha-da-rede"

// Endereço do sistema, sem caminho e sem barra no fim.
//   Produção:        "https://aqua-marine-ivory.vercel.app"
//   Preview do PR:   o endereço que a Vercel mostra no PR
//   No seu PC:       "http://192.168.0.10:3000"  (o IP do computador na mesma rede)
#define SERVIDOR_URL "https://aqua-marine-ivory.vercel.app"

// Admin › Botões ESP32 › "Criar e gerar token". Um token por botão; ele só aparece uma vez.
#define TOKEN_DO_BOTAO "cole-o-token-aqui"

// Botão ligado entre este pino e o GND (o resistor de pull-up é o de dentro do ESP32).
// Para o primeiro teste sem fiação, use 0: é o botão BOOT da placa.
#define PINO_BOTAO 27

// Caixa com vários botões numa placa só: tire o "//" da linha abaixo e ponha um item por botão, com o pino,
// o nível do pino com o botão apertado (LOW = botão ao GND, HIGH = botão ao 3V3) e o token do botão daquela
// mesa. Com esta linha, TOKEN_DO_BOTAO e PINO_BOTAO deixam de valer. O `preparar.mjs configurar` escreve isto.
// #define BOTOES {13, LOW, "token-do-botao-da-mesa-1"}, {12, LOW, "token-do-botao-da-mesa-2"}

// LED de estado. Na maioria das placas DevKit o LED azul é o pino 2.
#define PINO_LED 2
#define LED_ACESO HIGH

// Só para testar contra um Preview com a proteção da Vercel ligada (o "Protection Bypass for Automation"
// do projeto). Vazio = não envia.
#define VERCEL_BYPASS ""
