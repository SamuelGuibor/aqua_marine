import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { describe, expect, it } from "vitest";

import { chaveDoPdf, type ClienteS3, configDoS3, guardarPdf, lerPdf } from "./armazenamento";

const ID = "3f2c9a52-0b6e-4f0a-9d5e-1a2b3c4d5e6f";
const config = { bucket: "bucket-de-teste", regiao: "sa-east-1" };

/** Um S3 de mentira: guarda o que recebe e devolve o que tem. */
function s3Falso(): ClienteS3 & { objetos: Map<string, Uint8Array>; comandos: unknown[] } {
  const objetos = new Map<string, Uint8Array>();
  const comandos: unknown[] = [];
  return {
    objetos,
    comandos,
    send: async (comando: unknown) => {
      comandos.push(comando);
      if (comando instanceof PutObjectCommand) {
        objetos.set(comando.input.Key as string, comando.input.Body as Uint8Array);
        return {};
      }
      if (comando instanceof GetObjectCommand) {
        const dado = objetos.get(comando.input.Key as string);
        if (!dado) throw Object.assign(new Error("não existe"), { name: "NoSuchKey", $metadata: { httpStatusCode: 404 } });
        return { Body: { transformToByteArray: async () => dado } };
      }
      throw new Error("comando inesperado");
    },
  } as unknown as ClienteS3 & { objetos: Map<string, Uint8Array>; comandos: unknown[] };
}

describe("configDoS3", () => {
  it("precisa do bucket e da região", () => {
    expect(configDoS3({ S3_BUCKET: "b", AWS_REGION: "sa-east-1" })).toEqual({ bucket: "b", regiao: "sa-east-1" });
    expect(configDoS3({ S3_BUCKET: "b" })).toBeNull();
    expect(configDoS3({ AWS_REGION: "sa-east-1", S3_BUCKET: " " })).toBeNull();
  });
});

describe("PDF no S3", () => {
  it("guarda em exportacoes/<id>.pdf como application/pdf e lê de volta os mesmos bytes", async () => {
    const s3 = s3Falso();
    const pdf = new TextEncoder().encode("%PDF-1.7 teste");
    const chave = await guardarPdf(ID, pdf, { cliente: s3, config });
    expect(chave).toBe(`exportacoes/${ID}.pdf`);
    const put = s3.comandos[0] as PutObjectCommand;
    expect(put.input).toMatchObject({ Bucket: "bucket-de-teste", Key: chave, ContentType: "application/pdf" });
    expect(await lerPdf(chave, { cliente: s3, config })).toEqual(pdf);
  });

  it("objeto que não existe mais (ciclo de vida de 30 dias) volta null, sem erro", async () => {
    expect(await lerPdf(`exportacoes/${ID}.pdf`, { cliente: s3Falso(), config })).toBeNull();
  });

  it("só lê chave de exportação: qualquer outra volta null sem tocar no S3", async () => {
    const s3 = s3Falso();
    for (const ruim of ["", "../segredo", "neon/backup.sql.gz", `exportacoes/${ID}.csv`, `exportacoes/../${ID}.pdf`]) {
      expect(await lerPdf(ruim, { cliente: s3, config })).toBeNull();
    }
    expect(s3.comandos).toHaveLength(0);
  });

  it("recusa id que não é uuid e S3 sem configuração", async () => {
    expect(() => chaveDoPdf("../x")).toThrow();
    await expect(guardarPdf(ID, new Uint8Array([1]), { cliente: s3Falso(), config: null })).rejects.toThrow(/S3 não configurado/);
  });

  it("erro de verdade do S3 (permissão, rede) sobe, não vira 'não existe'", async () => {
    const quebrado = { send: async () => { throw Object.assign(new Error("negado"), { name: "AccessDenied", $metadata: { httpStatusCode: 403 } }); } } as unknown as ClienteS3;
    await expect(lerPdf(`exportacoes/${ID}.pdf`, { cliente: quebrado, config })).rejects.toThrow("negado");
  });
});
