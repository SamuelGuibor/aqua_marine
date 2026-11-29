// Só para testes (PGlite): grava no banco das migrations o dia de exemplo de RH · Pausas (SCRUM-77/78/79).
// Nada cai no Neon.
import type { PGlite } from "@electric-sql/pglite";

import { horaDoDia, type PausaDeExemplo } from "../exemplos/rh-pausas-dados";

const q = (v: string | null | undefined) => (v === null || v === undefined ? "null" : `'${v.replace(/'/g, "''")}'`);

/** Abre (ou reaproveita) a jornada do setor no dia e devolve o id. */
export async function jornadaDeTeste(pg: PGlite, setorId: string, dia: string): Promise<string> {
  const achada = await pg.query<{ id: string }>(`select id from jornada where setor_id = '${setorId}' and dia = '${dia}'`);
  if (achada.rows[0]) return achada.rows[0].id;
  const nova = await pg.query<{ id: string }>(
    `insert into jornada (setor_id, dia, aberta_em, origem) values ('${setorId}', '${dia}', '${horaDoDia(dia, "07:00")}', 'rh') returning id`,
  );
  return nova.rows[0].id;
}

/** Grava as pausas de exemplo, com o motivo resolvido pelo nome no catálogo do seed. */
export async function gravarPausasDeTeste(pg: PGlite, pausas: readonly PausaDeExemplo[]): Promise<void> {
  for (const p of pausas) {
    const jornadaId = await jornadaDeTeste(pg, p.setorId, p.dia);
    const motivo = p.motivo
      ? (
          await pg.query<{ id: string }>(
            `select id from pausa_motivo where categoria_id = ${q(p.categoriaId)} and nome = ${q(p.motivo)}
               and (setor_id is null or setor_id = '${p.setorId}') and ativo`,
          )
        ).rows[0]?.id
      : null;
    const planejada = p.categoriaId === "refeicao";
    const hora = (h: string | null | undefined) => (h ? q(horaDoDia(p.dia, h)) : "null");
    await pg.exec(`
      insert into pausa (id, setor_id, dia, jornada_id, inicio, fim, origem, categoria_id, motivo_id, motivo_texto,
        planejada, descricao, aviso_em, respondida_em, encerrada_por)
      values ('${p.id}', '${p.setorId}', '${p.dia}', '${jornadaId}', ${hora(p.inicio)}, ${hora(p.fim)}, '${p.origem}',
        ${q(p.categoriaId)}, ${q(motivo)}, ${q(p.motivo)}, ${planejada}, ${q(p.descricao)}, ${hora(p.aviso)},
        ${hora(p.respondida)}, ${p.fim ? "'contagem'" : "null"})`);
  }
}
