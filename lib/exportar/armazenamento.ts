// Guarda e lê o PDF de uma exportação no S3 (SCRUM-83). O CSV e o Excel não são guardados (refeitos a cada download);
// o PDF sim, porque gerar custa um navegador na Lambda. Chave `exportacoes/<id>.pdf`; o bucket apaga com 30 dias (regra de
// ciclo de vida, SCRUM-93). Credenciais pela cadeia padrão do SDK (`AWS_ACCESS_KEY_ID` e `AWS_SECRET_ACCESS_KEY`).
// Nunca imprima chaves nem segredos.
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export type ClienteS3 = Pick<S3Client, "send">;
export type ConfigS3 = { bucket: string; regiao: string };

const CHAVE = /^exportacoes\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** O bucket e a região do ambiente, ou `null` se faltar um dos dois. */
export function configDoS3(env: Record<string, string | undefined> = process.env): ConfigS3 | null {
  const bucket = env.S3_BUCKET?.trim();
  const regiao = env.AWS_REGION?.trim();
  return bucket && regiao ? { bucket, regiao } : null;
}

export const chaveDoPdf = (id: string): string => {
  if (!UUID.test(id)) throw new Error("Identificador de exportação inválido.");
  return `exportacoes/${id}.pdf`;
};

let clienteDoProcesso: { regiao: string; cliente: S3Client } | null = null;
function clientePadrao(regiao: string): S3Client {
  if (clienteDoProcesso?.regiao !== regiao) clienteDoProcesso = { regiao, cliente: new S3Client({ region: regiao }) };
  return clienteDoProcesso.cliente;
}

type Opcoes = { cliente?: ClienteS3; config?: ConfigS3 | null };

function usar({ cliente, config }: Opcoes): { cliente: ClienteS3; bucket: string } {
  const c = config === undefined ? configDoS3() : config;
  if (!c) throw new Error("S3 não configurado (faltam S3_BUCKET e AWS_REGION).");
  return { cliente: cliente ?? clientePadrao(c.regiao), bucket: c.bucket };
}

/** Grava o PDF da exportação `id` e devolve a chave (vai em `exportacao.arquivo_chave`). */
export async function guardarPdf(id: string, bytes: Uint8Array, opcoes: Opcoes = {}): Promise<string> {
  const chave = chaveDoPdf(id);
  const { cliente, bucket } = usar(opcoes);
  await cliente.send(new PutObjectCommand({ Bucket: bucket, Key: chave, Body: bytes, ContentType: "application/pdf" }));
  return chave;
}

/** Os bytes do PDF, ou `null` se a chave não é de uma exportação ou o objeto não existe (apagado pelo ciclo de vida). */
export async function lerPdf(chave: string, opcoes: Opcoes = {}): Promise<Uint8Array | null> {
  if (!CHAVE.test(chave)) return null;
  const { cliente, bucket } = usar(opcoes);
  try {
    const resposta = await cliente.send(new GetObjectCommand({ Bucket: bucket, Key: chave }));
    return resposta.Body ? await resposta.Body.transformToByteArray() : null;
  } catch (e) {
    const erro = e as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (erro.name === "NoSuchKey" || erro.$metadata?.httpStatusCode === 404) return null;
    throw e;
  }
}
