# Botões ESP32 · instalar, testar e trocar

Como pôr os botões nas mesas da Montagem e provar, mesa por mesa, que o aperto vira número na tela (SCRUM-91).
A ligação dos fios, a configuração e a gravação do aparelho estão em
[`firmware/botao-esp32/README.md`](../firmware/botao-esp32/README.md).

> **O banco é um só.** Todo aperto de teste, em casa, no preview ou na fábrica, entra na produção do dia (se a mesa
> tiver operadora e tamanho). Teste **antes do turno** ou com uma **operadora de teste** nas mesas, e compense no fim
> (seção 7). Nunca escreva token nem senha de Wi-Fi neste documento, em card ou em commit.

Para o primeiro teste de um botão num computador, siga [`botao-primeiro-teste.md`](botao-primeiro-teste.md).

## 1. Preparar o sistema (uma vez)

1. Gere o segredo dos tokens (na sua máquina; não cole em chat):

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

2. Cadastre o **mesmo valor** como `ESP32_PULSO_SEGREDO` na Vercel (Settings › Environment Variables, **Production**
   e **Preview**) e no `.env.local` de quem testa no computador. Variável nova na Vercel só vale **depois de um novo
   deploy** (Deployments › Redeploy).
3. Trocar o segredo invalida **todos** os tokens: cada botão precisa de um token novo gravado.

## 2. Testar sem o botão

O simulador faz as mesmas chamadas do aparelho. Crie um botão no Admin, copie o token e:

```powershell
$env:BOTAO_TOKEN = "cole-o-token-aqui"
```

Só o sinal de vida (o Admin passa a mostrar "Funcionando"; não conta nada):

```powershell
node scripts/botao/simular.mjs --url https://aqua-marine-ivory.vercel.app
```

O servidor só conta um aperto a cada **30 s por botão** (trava contra interferência na fiação); os outros voltam
`rapido_demais`. Por isso o `--intervalo 31000`.

Três apertos (**contam na mesa**):

```powershell
node scripts/botao/simular.mjs --url https://aqua-marine-ivory.vercel.app --apertos 3 --intervalo 31000 --confirmar
```

Queda de Wi-Fi com 15 apertos guardados, e depois a mesma chamada repetida (tem que voltar `duplicado`):

```powershell
node scripts/botao/simular.mjs --url https://aqua-marine-ivory.vercel.app --apertos 15 --intervalo 31000 --sem-rede --repetir --confirmar
```

Antes de o PR dos botões entrar na `main`, troque o endereço pelo do **preview** do PR.

## 3. Antes de ir à fábrica

- [ ] Um botão por mesa em uso cadastrado no Admin › Botões ESP32 (nome com o número da mesa, mesa escolhida).
- [ ] Um **botão reserva** cadastrado **sem mesa**, gravado e guardado com o responsável da AquaPulse.
- [ ] Cada ESP32 gravado com o próprio token e testado contra o preview (um aperto aparece na tela).
- [ ] Cabos USB de dados, uma fonte por mesa, fios e botões; uma etiqueta por mesa.
- [ ] Notebook com PlatformIO e o projeto **compilando sem internet** (compile uma vez com internet antes).
- [ ] Nome e senha do Wi-Fi da fábrica (2,4 GHz, sem tela de login).
- [ ] Produção publicada e `SERVIDOR_URL` apontando para ela.
- [ ] Cada mesa com **operadora e tamanho** em Montagem › Mesas (sem isso o aperto fica "mesa pendente" e não conta).

## 4. Na fábrica

1. Grave em cada botão o Wi-Fi da fábrica (`include/config.h` + `pio run -t upload`). O token continua o mesmo.
2. Fixe o botão na bancada, ligue a fonte e etiquete botão e fonte com o número da mesa.
3. No Admin › Botões ESP32, confira que todos estão **Funcionando** e anote a força do sinal de cada um (abaixo de
   −75 dBm, "fraco", costuma falhar: aproxime o roteador ou mude a posição do botão).
4. Abra a **Montagem** no tablet do setor.

## 5. Teste por mesa

Em cada mesa, com a tela da Montagem aberta:

1. Anote o número da mesa na tela.
2. Aperte uma vez: o número sobe 1 em até 2 s e a mesa mostra `pulso HH:MM · botão`.
3. Aperte mais 2 vezes, com pelo menos 31 s entre elas: o número fecha em **+3**.

**Queda de Wi-Fi** (em pelo menos uma mesa): desligue o roteador (ou leve o botão para fora do alcance), aperte
5 vezes, uma a cada 31 s (o LED pisca duas vezes e pausa), religue. Os 5 aparecem sozinhos, sem apertar de novo, e não duplicam.
**Não tire o botão da tomada** durante o teste: a fila é só na memória.

## 6. Quando um botão para

| O que se vê | O que fazer |
| --- | --- |
| Admin: **Sem sinal** | Conferir a tomada e o LED. Religar. Se o LED pisca duas vezes e pausa, é rede: **não desligue** se há apertos guardados. |
| LED pisca **bem rápido** | Token recusado: botão desativado (reativar) ou token antigo (gravar o novo). |
| Aperta e o número não sobe, botão Funcionando | Ver a mesa em Mesas (operadora e tamanho) e a mesa do botão no Admin. |
| Nada acende | Fonte ou cabo. Se persistir, trocar pelo reserva. |

### Trocar pelo reserva

1. Admin › Botões ESP32 › o botão que parou › **Editar nome ou mesa** › Mesa: **Sem mesa** › Salvar. (A mesa precisa
   ficar livre: um botão por mesa.)
2. No mesmo botão, **Desativar este botão** (ele não volta a contar sozinho se alguém religar).
3. No botão **reserva** › **Editar nome ou mesa** › escolha a mesa › Salvar.
4. Ligue o reserva na mesa e troque a etiqueta. Ele já está gravado: não precisa de token novo.
5. Aperte uma vez e confira o número na tela (depois compense com o −1).
6. Anote a troca na tabela abaixo.

O botão que parou vira o próximo reserva depois de consertado: reative, deixe sem mesa e teste. Se o token pode ter
vazado (botão perdido), use **Gerar novo token** antes de reutilizar.

Os apertos já contados continuam na mesa e na operadora da época. Os apertos feitos enquanto um botão está
desativado não contam, mesmo que cheguem depois de reativado; os guardados de antes de desativar contam quando ele
voltar (se não for desligado). Gravar o ESP32 de novo reinicia a placa e **apaga os apertos que ela ainda não
enviou**: antes de regravar, espere o LED ficar aceso direto. Com o token recusado ele não fica: o que estiver
guardado se perde na regravação.

## 7. Desfazer os testes

Prefira **compensar** a apagar: o livro-razão da produção não perde linha.

1. Anote quantos apertos de teste cada mesa recebeu.
2. **Antes de trocar a operadora ou o tamanho da mesa**, toque em **−1** na Montagem (ou use o lápis em Mesas, que
   pede motivo) até tirar exatamente os apertos de teste. O ajuste vale para a operadora e o tamanho atuais da mesa:
   por isso compense antes de devolver a mesa à operadora de verdade.
3. Se a mesa já voltou para a operadora real e é o **mesmo dia**: em Montagem › Mesas, ponha por um momento a
   operadora de teste (e o tamanho usado no teste) na mesa, tire os apertos com −1 ou com o lápis, e devolva a
   operadora e o tamanho de verdade. Avise a mesa para não apertar o botão enquanto isso.
4. Só a partir do dia seguinte a Administração pode corrigir em RH › Desempenho (com motivo). Essa correção ajusta o
   total do dia por operadora e tamanho, **não** o número de uma mesa.
5. Confira na tela que a contagem do dia bate com a produção real e registre abaixo o que foi feito.

Apagar linhas direto no banco só em último caso, **com confirmação do responsável antes**.

## 8. Registro da instalação

Data: ____/____/______ · Quem instalou: ____________________ · Rede usada (só o nome, sem senha): ______________

| Mesa | Botão (nome no Admin) | Porta | Sinal (dBm) | 1 aperto | 10 apertos = +10 | Queda de Wi-Fi | Testes compensados (quantos, como) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | | |
| 2 | | | | | | | |
| 3 | | | | | | | |
| 4 | | | | | | | |
| 5 | | | | | | | |
| 6 | | | | | | | |
| Reserva | | — | | | | — | |

Troca pelo reserva (fazer uma vez, no dia da instalação):

| Data | Mesa | Botão que saiu | Botão que entrou | Quem fez | Funcionou? |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

Responsável pelo botão reserva e pelas trocas no dia a dia: ____________________

## O que falta (só com os aparelhos na mão)

Os critérios do SCRUM-91 são de bancada e de fábrica: botões "Funcionando" por mesa (CA1), um aperto e dez apertos
por mesa (CA2, CA3), queda de Wi-Fi (CA4), troca pelo reserva (CA5), preencher a seção 8 (CA6) e a contagem do dia
batendo depois dos testes (CA7).
