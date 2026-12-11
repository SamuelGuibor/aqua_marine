# Primeiro teste de um botão ESP32, passo a passo

Para configurar um botão num computador com Windows, com a placa ligada no USB, usando o sistema publicado em
<https://aqua-marine-ivory.vercel.app>. Instalação nas mesas: [`botoes-esp32.md`](botoes-esp32.md). Fios, LED e erros:
[`firmware/botao-esp32/README.md`](../firmware/botao-esp32/README.md).

> **O banco é o de produção.** Cada aperto conta na produção do dia. De preferência, teste num **dia sem produção**,
> com uma operadora de teste, e desfaça no mesmo dia (passo 7). O −1 tira as placas, mas não desfaz o resto: o dia da
> Montagem fica aberto, e um aperto 15 min ou mais depois do último registro do dia grava uma parada "Sem motivo" desde
> ele (antes do turno, a espera até a produção começar vira parada). Testando em dia com produção, avise o RH.

## 1. Uma vez só, em qualquer computador: o segredo dos tokens

Sem isto o sistema responde 503 e o Admin não cria botão.

1. Gere um valor (num computador com Node; o resultado é secreto, não cole em chat):

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

2. Na Vercel: projeto **aqua-marine** › Settings › Environment Variables › **Add**. Nome `ESP32_PULSO_SEGREDO`, valor o
   gerado, ambientes **Production** e Preview.
3. Deployments › o último de **Production** › ⋯ › **Redeploy**. A variável só vale depois disso.

## 2. No computador que vai gravar a placa

Instale, se ainda não houver:

| O quê | Onde | Atenção |
| --- | --- | --- |
| Git | <https://git-scm.com/download/win> | |
| Node.js 22 ou mais novo | <https://nodejs.org> | versão LTS |
| Python 3 | <https://www.python.org/downloads/> | marque **Add python.exe to PATH** |
| Driver do USB da placa | CP210x ou CH340, conforme o chip perto do conector | só se a porta não aparecer |

Depois abra um **PowerShell novo**. Primeira vez neste computador:

```powershell
git clone https://github.com/SamuelGuibor/aqua_marine.git
```

```powershell
cd aqua_marine
```

Se o projeto já estiver lá, entre na pasta dele e atualize:

```powershell
git pull
```

Não precisa de `npm ci` nem de `.env.local`. Confira as ferramentas (se faltar o PlatformIO, o script oferece
instalar):

```powershell
node scripts/botao/preparar.mjs conferir
```

## 3. No sistema (navegador, como administrador)

1. **Tablet de teste.** Admin › Tablets › **+ Novo tablet**: nome `Tablet de teste`, setor Montagem. Copie o ID. Abra
   <https://aqua-marine-ivory.vercel.app/configurar-tablet> e cole o ID.
   **Nunca use o ID do tablet de verdade:** o aparelho da fábrica seria desconectado.
2. **Mesa.** Em <https://aqua-marine-ivory.vercel.app/fabrica/montagem/mesas>: anote como a mesa 1 está; em
   **Operadoras**, adicione `TESTE`; escolha `TESTE` e um tamanho na mesa 1.
3. **Botão.** Em <https://aqua-marine-ivory.vercel.app/admin/botoes>: **+ Novo botão**, nome `Botão de teste`, Mesa 1 ›
   **Criar e gerar token** › **Copiar token**. Ele aparece **uma vez**: deixe a tela aberta até colar no passo 5 (se
   perder, use "Gerar novo token").

## 4. O botão

Ligue o botão entre o **GPIO 27** e o **GND** (sem resistor). Sem fio nenhum, dá para testar com o botão **BOOT** da
placa: responda `0` quando o script perguntar o pino.

## 5. Configurar e gravar

Ligue a placa no USB e, na pasta do projeto:

```powershell
node scripts/botao/preparar.mjs
```

Ele faz, na ordem:

1. confere o PlatformIO e mostra as portas USB;
2. pergunta o nome e a senha do Wi-Fi (rede de **2,4 GHz**), o endereço (Enter para o de produção), o token (cole com o
   botão direito do mouse e tecle Enter; ele não aparece) e os pinos;
3. testa o endereço e o token: tem que responder **O sistema aceitou o token** e **Mesa 1 pronta**;
4. compila e grava (a primeira vez baixa centenas de MB e demora alguns minutos);
5. abre o monitor da placa (Ctrl+C para sair).

No monitor, o certo é:

```
[wifi] conectado: IP ...
[vida] ok (sinal -58 dBm): ...
[botao] aperto 1 registrado (na fila: 1)
[envio] 1 aperto(s) aceito(s), restam 0: ... "contou" ...
```

Para repetir só um passo: `configurar`, `testar`, `gravar` ou `monitor` depois do nome do script.

## 6. Validar

Deixe a Montagem aberta (<https://aqua-marine-ivory.vercel.app/fabrica/montagem>) e o monitor ligado.

| Teste | Esperado |
| --- | --- |
| [ ] Admin › Botões ESP32 | O botão está **Funcionando**, com firmware 1.0.0 e a força do Wi-Fi |
| [ ] 1 aperto | A mesa 1 sobe 1 em até 2 s e mostra `pulso HH:MM · botão` |
| [ ] 3 apertos, 31 s entre eles (trava de 30 s por botão) | Sobe exatamente 3 |
| [ ] 2 toques muito rápidos | Sobe só 1 |
| [ ] Wi-Fi desligado (roteador), 3 apertos com 31 s entre eles, religar | LED pisca duas vezes e pausa; ao voltar, sobem os 3 sozinhos |
| [ ] Esperar 1 minuto sem apertar, apertar | Sobe em até 2 s |
| [ ] Desativar o botão no Admin e apertar | LED pisca bem rápido; não sobe |
| [ ] Reativar e esperar 1 minuto | Volta a contar; o apertado desativado não entra |
| [ ] Tirar da tomada e ligar de novo, apertar | Volta a contar |

**Não tire a placa da tomada** com apertos guardados: eles ficam só na memória.

## 7. Desfazer o teste (no mesmo dia)

Nesta ordem, para nenhum aperto depois cair na operadora de verdade:

1. Espere o LED ficar **aceso direto** (nada guardado) e **tire a placa da tomada**.
2. Admin › Botões ESP32 › `Botão de teste` › **Editar nome ou mesa** › Mesa: **Sem mesa** › Salvar.
3. Na Montagem, toque em **−1** na mesa 1 até o número voltar ao que era antes do teste.
4. Em Mesas, devolva a operadora e o tamanho anotados e remova a operadora `TESTE`.
5. Admin › Tablets › `Tablet de teste` › **Desvincular este tablet**.

## Se der errado

| O que aparece | O que fazer |
| --- | --- |
| `503` ou "sem o ESP32_PULSO_SEGREDO" | Refaça o passo 1 e o Redeploy; depois gere um token novo. |
| `token_invalido` | Token colado pela metade, ou gerado antes de mudar o segredo: gere outro. |
| `404` | O deploy ainda não terminou, ou o endereço está errado. |
| Nenhuma porta USB | Cabo de dados, outra porta USB, driver CP210x/CH340. |
| `Failed to connect` ao gravar | Segure **BOOT** quando aparecer `Connecting...`. |
| **Erro de compilação** | O firmware ainda não tinha sido compilado quando este guia foi escrito: copie a mensagem e peça a correção. Antes de enviar, apague senha do Wi-Fi e token, se alguma linha do `config.h` aparecer nela. |
| `[wifi] tentando conectar...` sem parar | Senha, rede só de 5 GHz, ou rede com tela de login. |
