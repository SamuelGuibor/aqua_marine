# Serviço de PDF (AWS Lambda)

Projeto à parte, **fora do build do Next** (tem o próprio `package.json`, `package-lock.json` e testes). Gera o PDF dos
relatórios do painel Exportar (SCRUM-82/83) e do relatório mensal por e-mail (SCRUM-84).

## Como funciona

```
RH clica "Baixar PDF"
  → Server Action gerarExportacao (Vercel)
      cria um token curto (5 min) com os filtros e o período
      POST <PDF_SERVICE_URL>  { url: "<APP_URL>/relatorio/<tipo>?t=<token>", rodape: "Gerado em …" }
                              Authorization: Bearer <PDF_SERVICE_TOKEN>
        → esta Lambda abre a url no Chromium, espera a folha e imprime (A4 retrato, fundo impresso,
          rodapé "Gerado em … · página N de M" em todas as páginas)
      ← PDF
      grava no S3 (exportacoes/<id>.pdf) e na tabela exportacao (arquivo_chave)
  → GET /api/exportar/<id> entrega o PDF do S3
```

A página de impressão (`/relatorio/<tipo>`) usa o **mesmo componente** da prévia do painel (`FolhaRelatorio`), por isso o
arquivo sai igual ao que o RH viu na tela.

## Rotas

| Rota | O que faz |
| --- | --- |
| `GET /saude` | `200 {"ok":true}` se o serviço está configurado; `503` se faltar `PDF_SERVICE_TOKEN` ou `ORIGENS_PERMITIDAS`. Sem token (é a rota do monitor, SCRUM-94). |
| `POST /` | Corpo `{ "url", "rodape" }` + `Authorization: Bearer <token>`. `401` sem o token certo, `400` para corpo ruim ou endereço que não é do app, `200 application/pdf`, `502` se a página respondeu erro (ex.: token da página vencido), `504` se o Chromium não terminou a tempo. |

O serviço só abre `https://<origem permitida>/relatorio/<tipo>`. Outro domínio, outro caminho, `http`, usuário/senha na URL
ou fragmento viram `400`. Dentro da página, qualquer pedido para outro domínio é cortado.

## Variáveis (da Lambda)

| Nome | Para quê |
| --- | --- |
| `PDF_SERVICE_TOKEN` | Segredo compartilhado com o app (o mesmo valor em `PDF_SERVICE_TOKEN` na Vercel). Pelo menos 16 caracteres; gere um de 32 bytes. |
| `ORIGENS_PERMITIDAS` | Origens do app, separadas por vírgula, sem caminho. Ex.: `https://aquapulse.exemplo.com`. |
| `PERMITIR_HTTP_LOCAL` | Só para teste local: `1` aceita `http://localhost` e `http://host.docker.internal`. **Não defina na Lambda.** |
| `CHROME_PATH` | Só para teste local sem Docker: caminho de um Chrome/Chromium. **Não defina na Lambda.** |

Gerar o token:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Nunca coloque o token no código, no Git, no chat nem no log do serviço (o serviço não o registra).

## Testes

```powershell
cd services/pdf
npm ci
npm test
```

Cobrem autenticação, endereços permitidos, corpo, rodapé e o adaptador da Function URL (o Chromium é de mentira nos
testes). O CI roda isso no job `pdf-servico`.

### Gerar um PDF de verdade no computador

Com o app rodando (`npm run dev -- --port 3083`) e o serviço local:

```powershell
$env:PDF_SERVICE_TOKEN = "um-segredo-de-teste-com-16-ou-mais"
$env:ORIGENS_PERMITIDAS = "http://localhost:3083"
$env:PERMITIR_HTTP_LOCAL = "1"
$env:CHROME_PATH = "<caminho do Chrome ou do Chromium do Playwright>"
node local.mjs
```

No `.env.local` do app: `PDF_SERVICE_URL=http://localhost:8787`, o mesmo `PDF_SERVICE_TOKEN`, `APP_URL=http://localhost:3083`.

### Testar a imagem como a Lambda (Docker)

A imagem base da AWS traz o emulador de Lambda. Com o app em `localhost:3083`:

```powershell
docker build --platform linux/amd64 --provenance=false -t aquapulse-pdf:teste .
docker run -d --name pdf-teste --memory 2g -p 9183:8080 `
  -e PDF_SERVICE_TOKEN=token-de-teste-com-16-ou-mais `
  -e ORIGENS_PERMITIDAS=http://host.docker.internal:3083 `
  -e PERMITIR_HTTP_LOCAL=1 aquapulse-pdf:teste
```

Chame `POST http://localhost:9183/2015-03-31/functions/function/invocations` com um evento no formato da Function URL
(`rawPath`, `requestContext.http.method`, `headers.authorization`, `body`). Apague com `docker rm -f pdf-teste`.

## Publicar na AWS (região `sa-east-1`, a do bucket do S3)

Pré-requisitos: AWS CLI configurada (`aws configure`), Docker Desktop aberto, e `<CONTA>` = o número da conta AWS.

1. **Repositório de imagens (ECR)**, uma vez só: console ECR → *Create repository* → nome `aquapulse-pdf` (privado).
   Opcional: regra de ciclo de vida *Qualquer* + *Número de imagens maior que 5* + *Expirar*, para não acumular imagens.
2. **Construir e enviar a imagem** (x86_64: o pacote do Chromium do npm traz só o binário x64; `--provenance=false`
   porque o Lambda recusa imagens com atestado de procedência):

   ```powershell
   aws ecr get-login-password --region sa-east-1 | docker login --username AWS --password-stdin <CONTA>.dkr.ecr.sa-east-1.amazonaws.com
   ```

   ```powershell
   docker build --platform linux/amd64 --provenance=false -t aquapulse-pdf services/pdf
   ```

   ```powershell
   docker tag aquapulse-pdf:latest <CONTA>.dkr.ecr.sa-east-1.amazonaws.com/aquapulse-pdf:latest
   ```

   ```powershell
   docker push <CONTA>.dkr.ecr.sa-east-1.amazonaws.com/aquapulse-pdf:latest
   ```

3. **Criar a função** (console Lambda → *Create function* → *Container image*):
   - Nome `aquapulse-pdf`, imagem `aquapulse-pdf:latest` do ECR, arquitetura **x86_64**.
   - *Configuration → General*: memória **2048 MB**, tempo máximo **1 min**.
   - *Configuration → VPC*: **nenhuma**. Dentro de VPC a função precisaria de NAT Gateway (cerca de US$ 32/mês) só para sair à internet.
   - *Configuration → Environment variables*: `PDF_SERVICE_TOKEN` e `ORIGENS_PERMITIDAS` (tabela acima).
   - *Configuration → Function URL*: **Create**, tipo de autenticação **NONE**, CORS desligado. A proteção é o cabeçalho com o
     token, conferido pelo código. Se a chamada responder `403`, confira em *Permissions → Resource-based policy* se existem as
     duas permissões públicas: `lambda:InvokeFunctionUrl` e `lambda:InvokeFunction`.
   - Copie a URL (`https://<id>.lambda-url.sa-east-1.on.aws/`): é o `PDF_SERVICE_URL`.
4. **Conferir:**

   ```powershell
   curl.exe https://<id>.lambda-url.sa-east-1.on.aws/saude
   ```

   Deve responder `200`. Sem o cabeçalho, `POST` na raiz responde `401`; com o token certo e uma `url` de outro domínio, `400`.
5. **Variáveis do app** (Vercel; SCRUM-92) e `.env.local`: `PDF_SERVICE_URL`, `PDF_SERVICE_TOKEN` (o mesmo valor da Lambda),
   `APP_URL` (endereço público do app, igual ao que está em `ORIGENS_PERMITIDAS`), `S3_BUCKET`, `AWS_REGION`,
   `AWS_ACCESS_KEY_ID` e `AWS_SECRET_ACCESS_KEY`.
6. **Bucket** (SCRUM-93): os PDFs ficam em `exportacoes/<id>.pdf`. O usuário IAM do app precisa de `s3:PutObject` e
   `s3:GetObject` em `arn:aws:s3:::<bucket>/exportacoes/*`. Regra de ciclo de vida: apagar o prefixo `exportacoes/` com 30
   dias (depois disso, "baixar de novo" um PDF antigo responde 404 e o RH gera outro pelo painel).

### Atualizar o código depois

Repita o `build`, o `tag` e o `push` do passo 2 e então:

```powershell
aws lambda update-function-code --function-name aquapulse-pdf --image-uri <CONTA>.dkr.ecr.sa-east-1.amazonaws.com/aquapulse-pdf:latest --region sa-east-1
```

### Trocar o token

Gere um novo, atualize `PDF_SERVICE_TOKEN` na Lambda e na Vercel (nessa ordem não importa, mas faça os dois seguidos: entre
um e outro o PDF responde `401`).

## Limites e cuidados

- **Resposta de até 6 MB** (limite da Function URL, resposta em memória). Os relatórios do sistema têm algumas centenas de KB.
- **Cold start:** subir o Chromium frio leva alguns segundos (esperado: até uns 10 s). O app espera no máximo **30 s**; passou
  disso, a exportação fica `erro` e o painel mostra "Não foi possível gerar o PDF. Tente de novo ou baixe em Excel."
- **Deploy de preview da Vercel** costuma ter proteção de deploy: o Chromium da Lambda levaria `401` na página. Use o domínio de
  produção em `APP_URL`/`ORIGENS_PERMITIDAS`.
- **Custo estimado:** de US$ 0 a 1 por mês (cota gratuita da Lambda cobre cerca de 40 mil PDFs; ECR cerca de US$ 0,10).
- **Fontes:** a folha usa as fontes do próprio app (carregadas pela página). O Chromium da Lambda não precisa de fontes instaladas.
- O token da página de impressão (`?t=`) vale 5 minutos e vai na URL: o serviço nunca registra a URL nem a query.
