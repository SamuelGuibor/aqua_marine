# Botão ESP32 das mesas da Montagem

**Atalho:** na raiz do projeto, `node scripts/botao/preparar.mjs` configura, testa, grava e abre o monitor; o passo a
passo está em [`docs/botao-primeiro-teste.md`](../../docs/botao-primeiro-teste.md).

Um ESP32 por mesa, com um botão físico. Cada aperto vira um pulso em `POST /api/pulsos`; o sistema soma uma placa na
mesa em que o botão está cadastrado. Sem Wi-Fi, os apertos ficam guardados e sobem quando a rede volta.

## 1. Material

- Placa **ESP32 DevKit** comum (ESP-WROOM-32) e cabo USB **de dados** (muito cabo só carrega).
- Um botão de apertar (normalmente aberto) e dois fios.
- Fonte USB de tomada (5 V) para usar na bancada.

## 2. Ligação dos fios

```
GPIO 27 ───────┐
               [ botão ]
GND ───────────┘
```

- Não precisa de resistor: o firmware liga o pull-up interno do ESP32.
- LED de estado: o LED azul da própria placa (GPIO 2). Placa sem LED: ligue um LED com resistor de 330 Ω entre o
  pino e o GND e ajuste `PINO_LED`.
- **Primeiro teste sem fiação:** ponha `PINO_BOTAO 0` no `config.h`. É o botão **BOOT** da placa (não o segure
  enquanto ela liga).

### Caixa com vários botões numa placa só

A partir do firmware 1.1.0, uma placa lê vários botões. Cada botão tem o seu pino e o seu **token** (um botão
cadastrado por mesa no Admin); é o token que diz de qual mesa é o aperto.

1. `node scripts/botao/preparar.mjs descobrir` grava um programa que só lê os pinos: aperte um botão de cada vez e
   anote o pino e se ele foi para BAIXO (botão ao GND) ou ALTO (botão ao 3V3).
2. `node scripts/botao/preparar.mjs` e responda a quantidade de botões: ele pergunta pino, nível e token de cada um e
   escreve a linha `#define BOTOES` no `config.h`.

Os pinos 34 a 39 não têm resistor interno: botão neles só funciona com resistor na fiação (10 kΩ). O LED nunca fica
no pino de um botão: a placa contaria apertos sozinha.

## 3. Instalar o PlatformIO (uma vez)

Pelo VS Code (extensão **PlatformIO IDE**) ou pela linha de comando:

```powershell
pip install platformio
```

Se o Windows não reconhecer a placa no USB, instale o driver do chip serial dela (**CP210x** ou **CH340**).

## 4. Configurar

1. No sistema, entre como administrador e abra **Admin › Botões ESP32 › + Novo botão**. Dê um nome, escolha a mesa
   e toque em **Criar e gerar token**. Copie o token: ele só aparece uma vez.
2. Nesta pasta, copie o exemplo:

   ```powershell
   Copy-Item include/config.example.h include/config.h
   ```

3. Preencha o `include/config.h`:

   | Campo | O que pôr |
   | --- | --- |
   | `WIFI_NOME`, `WIFI_SENHA` | Rede de **2,4 GHz**, com nome e senha comuns (sem tela de login). |
   | `SERVIDOR_URL` | Endereço do sistema, sem `/api` e sem barra no fim (ver abaixo). |
   | `TOKEN_DO_BOTAO` | O token copiado do Admin. Um por botão. |
   | `PINO_BOTAO`, `PINO_LED`, `LED_ACESO` | Só mude se a ligação for diferente. |
   | `VERCEL_BYPASS` | Vazio. Só para um Preview com a proteção da Vercel ligada. |

O `config.h` está no `.gitignore`. **Nunca** escreva senha de Wi-Fi ou token no exemplo, em card, em documento ou em
commit.

### Que endereço usar

| Onde testar | `SERVIDOR_URL` |
| --- | --- |
| Produção (depois de o PR entrar na `main`) | `https://aqua-marine-ivory.vercel.app` |
| Preview do PR | o endereço que a Vercel publica no PR |
| No seu computador (`npm run dev`) | `http://IP-DO-COMPUTADOR:3000`, com a placa na mesma rede |

O banco é **um só**: aperto de teste em qualquer um dos três conta na produção do dia (se a mesa tiver operadora e
tamanho). Para o token valer, o `ESP32_PULSO_SEGREDO` do servidor testado tem que ser o mesmo de onde o token foi
gerado.

No teste local, o Windows pode pedir para liberar o Node no firewall: libere para a rede privada.

## 5. Compilar, gravar e ler o monitor serial

Dentro de `firmware/botao-esp32/`:

```powershell
pio run
```

```powershell
pio run -t upload
```

```powershell
pio device monitor
```

A primeira compilação baixa a plataforma do ESP32 (algumas centenas de MB). Depois disso, compila e grava **sem
internet** (a versão está fixa no `platformio.ini` e não há biblioteca de fora). Antes de ir à fábrica, compile uma
vez no notebook que vai junto.

Se a gravação não começar (`Failed to connect`), segure o botão **BOOT** da placa quando aparecer `Connecting...`.

### O que o monitor mostra quando está certo

```
AquaPulse - botao da mesa - firmware 1.0.0
[ligado] numero desta ligacao: 2850193846; botao no pino 27; servidor https://...
[wifi] conectado: IP 192.168.0.57, sinal -58 dBm
[vida] ok (sinal -58 dBm): {"ok":true,...,"botao":{"nome":"Botão da mesa 1","mesa":1,"mesaPronta":true}}
[botao] aperto 1 registrado (na fila: 1)
[envio] 1 aperto(s) aceito(s), restam 0: {...,"resultados":[{...,"resultado":"contou"}]}
```

Cada aperto volta com um resultado:

| Resultado | Quer dizer |
| --- | --- |
| `contou` | Somou uma placa na mesa. |
| `mesa_pendente` | Guardado, **não contou**: o botão está sem mesa, ou a mesa sem operadora ou sem tamanho (configure em Mesas). |
| `duplicado` | O sistema já tinha esse aperto (reenvio). |
| `rapido_demais` | Menos de 30 s depois do último que contou neste botão: ignorado (trava do servidor). |
| `botao_inativo` | Apertado enquanto o botão estava desativado no Admin: não conta, mesmo chegando depois de reativar. |

## 6. O que o LED diz

A linha de cima ganha quando duas situações acontecem juntas.

| LED | Situação | O que fazer |
| --- | --- | --- |
| Um apagão (ou um clarão) curto, duas vezes | Aperto registrado no botão | Nada. |
| Pisca **bem rápido** | Token recusado (botão desativado, token antigo ou errado). Tenta de novo a cada 1 min | Conferir o Admin e o `TOKEN_DO_BOTAO`. |
| **Três piscadas** e pausa | Fila cheia: passou de 500 apertos sem enviar e o mais antigo foi descartado | Religar a rede. Os descartados não voltam. |
| **Duas piscadas** e pausa | Há apertos guardados, ainda não enviados (sem rede, sem resposta ou subindo) | Não desligar o botão: os apertos estão só na memória. |
| **Aceso** direto | Pronto: Wi-Fi e sistema respondendo, e nada por enviar | Nada. |
| Pisca **devagar** | Conectando (sem nada guardado) | Esperar; se não passar, conferir rede, senha e endereço no monitor. |

## 7. Como funciona

- **Debounce:** o aperto vale quando o contato fica firme por 20 ms, depois de o botão ter sido solto, e pelo menos
  300 ms depois do aperto anterior. Botão travado conta uma vez só.
- **Número da ligação e sequência:** a cada vez que liga, o ESP32 sorteia um `boot_id`; cada aperto leva um `seq`
  crescente. Reenviar não conta de novo.
- **Hora do aperto:** o botão manda quanto tempo passou desde o aperto (`atraso_ms`); o sistema calcula a hora.
- **Fila:** 500 apertos na memória, enviados de 25 em 25, do mais antigo para o mais novo. **Tirar da tomada apaga a
  fila.**
- **Sinal de vida:** a cada 30 s; sem ele por 2 min o Admin mostra "Sem sinal".
- **HTTPS:** o certificado é sempre conferido, com as raízes de `include/certificados.h` (geradas por
  `node gerar-certificados.mjs`). `http://` só serve para teste na rede local.

Fora desta versão: atualização pelo ar, portal para configurar o Wi-Fi no próprio botão, caixa, e mais de um botão
por placa.

## 8. Problemas comuns

| No monitor | Causa e saída |
| --- | --- |
| `Falta include/config.h` (na compilação) | Faça o passo 4.2. |
| `[wifi] tentando conectar...` sem parar | Nome ou senha errados, rede de 5 GHz, ou sinal fraco. |
| `[rede] sem conexao com ...` | Endereço errado, internet fora, ou (local) firewall do computador. |
| `token recusado ... token_invalido` | Token colado errado, ou o servidor tem outro `ESP32_PULSO_SEGREDO`. |
| `token recusado ... token_antigo` | Geraram um token novo no Admin: grave o novo. |
| `token recusado ... botao_desativado` | Reative no Admin. Os apertos feitos enquanto estava desativado não contam; os guardados de antes contam. |
| `401 que nao veio do sistema` | Preview protegido pela Vercel: preencha `VERCEL_BYPASS`. |
| `503` | O servidor está sem `ESP32_PULSO_SEGREDO`: cadastre na Vercel e publique de novo. |
| `status 404` | Endereço errado, ou a versão publicada ainda não tem `/api/pulsos`. |
