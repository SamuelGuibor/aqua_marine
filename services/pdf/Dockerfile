# Serviço de PDF do AquaPulse (SCRUM-83): AWS Lambda em imagem de container, com o Chromium do @sparticuz/chromium.
# Construir para x86_64 (o pacote do npm traz só o binário x64): docker build --platform linux/amd64 --provenance=false
FROM public.ecr.aws/lambda/nodejs:22

WORKDIR ${LAMBDA_TASK_ROOT}

# Dependências primeiro (camada em cache enquanto package-lock.json não mudar).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

# arquivo.função: src/lambda.mjs exporta `handler`.
CMD ["src/lambda.handler"]
