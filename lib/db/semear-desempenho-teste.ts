// Só para testes de integração (PGlite): grava os dias de exemplo do Desempenho (lib/exemplos/desempenho-dados.ts)
// como jornadas, lotes, registros e pausas de verdade, depois do seed. Nada cai no Neon.
import type { PGlite } from "@electric-sql/pglite";

import type { SetorId } from "../dominio/tablets";
import { contaDoExemplo, idDaMedida, instanteLocal } from "../exemplos/historico-dados";
import type { DiaDesempenho } from "../exemplos/desempenho-dados";

const texto = (v: string | number | null | undefined) => (v === null || v === undefined ? "null" : `'${v}'`);

export type BancoDoDesempenho = {
  admin: string;
  tablets: Map<string, string>;
  operadoras: Map<string, string>;
  mesas: Map<number, string>;
  jornadas: Map<string, string>;
};

/** Grava os dias e devolve os ids criados. Precisa das migrations e do `semearBanco` antes. */
export async function semearDesempenho(pg: PGlite, dias: Readonly<Record<SetorId, readonly DiaDesempenho[]>>): Promise<BancoDoDesempenho> {
  let n = 0;
  const uuid = () => `00000000-0000-4000-9000-${String(++n).padStart(12, "0")}`;
  const um = async <T>(consulta: string) => (await pg.query<T>(consulta)).rows[0];
  const { id: admin } = await um<{ id: string }>("select id::text as id from usuario where papel = 'admin' limit 1");
  const banco: BancoDoDesempenho = { admin, tablets: new Map(), operadoras: new Map(), mesas: new Map(), jornadas: new Map() };
  for (const r of (await pg.query<{ id: string; numero: number }>("select id::text as id, numero from mesa")).rows) {
    banco.mesas.set(r.numero, r.id);
  }
  let codigo = 500;
  const idDoTablet = async (setor: SetorId, nome: string) => {
    const chave = `${setor}:${nome}`;
    if (!banco.tablets.has(chave)) {
      const { id } = await um<{ id: string }>(`
        insert into tablet (nome, setor_id, codigo, codigo_seq, criado_por)
        values ('${nome}', '${setor}', 'TAB-DES-${++codigo}', ${codigo}, '${admin}') returning id::text as id`);
      banco.tablets.set(chave, id);
    }
    return banco.tablets.get(chave)!;
  };
  const idDaOperadora = async (nome: string) => {
    if (!banco.operadoras.has(nome)) {
      const { id } = await um<{ id: string }>(`insert into operadora (nome) values ('${nome}') returning id::text as id`);
      banco.operadoras.set(nome, id);
    }
    return banco.operadoras.get(nome)!;
  };

  for (const setor of ["inj", "mon", "tes"] as const) {
    for (const d of dias[setor]) {
      const tabletId = d.tablet ? await idDoTablet(setor, d.tablet) : null;
      const fechadaEm = d.fim ? instanteLocal(d.dia, d.fim) : null;
      const { id: jornadaId } = await um<{ id: string }>(`
        insert into jornada (setor_id, dia, aberta_em, fechada_em, fechamento, fechada_por_tablet_id, fechada_com_zero,
          origem, sem_horario, operadoras_informadas)
        values ('${setor}', '${d.dia}', ${texto(d.inicio ? instanteLocal(d.dia, d.inicio) : null)}, ${texto(fechadaEm)},
          ${fechadaEm ? "'manual'" : "null"}, ${texto(d.fechadaComZero ? tabletId : null)}, ${d.fechadaComZero ? "true" : "false"},
          '${d.origem}', ${d.semHorario ? "true" : "false"}, ${texto(d.operadorasInformadas)}) returning id::text as id`);
      banco.jornadas.set(`${setor}:${d.dia}`, jornadaId);
      const lotes = new Map<number, string>();
      let sequencia = 0;
      let correcaoId: string | null = null;
      for (const r of d.registros) {
        const em = instanteLocal(d.dia, r.em ?? d.inicio ?? "12:00");
        const origem = r.origem ?? "tablet";
        let loteId: string | null = null;
        if (setor !== "mon" && origem === "tablet") {
          if (!lotes.has(r.medida)) {
            const id = uuid();
            await pg.exec(`
              insert into lote (id, setor_id, jornada_id, dia, medida_id, sequencia, aberto_em, fechado_em, motivo_fechamento)
              values ('${id}', '${setor}', '${jornadaId}', '${d.dia}', ${idDaMedida(r.medida)}, ${++sequencia}, '${em}', '${em}', 'troca_medida')`);
            lotes.set(r.medida, id);
          }
          loteId = lotes.get(r.medida)!;
        }
        if (r.natureza === "correcao" && !correcaoId) {
          ({ id: correcaoId } = await um<{ id: string }>(`
            insert into correcao_registro (tipo, setor_id, dia, jornada_id, usuario_id, motivo, antes, depois)
            values ('correcao', '${setor}', '${d.dia}', '${jornadaId}', '${admin}', 'Toques esquecidos no fim do dia',
              '{"total":312}', '{"total":315}') returning id::text as id`));
        }
        const { placas, ciclos } = contaDoExemplo(r);
        await pg.exec(`
          insert into registro_producao
            (id, setor_id, dia, jornada_id, lote_id, tipo, natureza, quantidade, placas, ciclos, medida_id,
             mesa_id, operadora_id, origem, tablet_id, usuario_id, correcao_id, ocorrido_em)
          values ('${uuid()}', '${setor}', '${d.dia}', '${jornadaId}', ${texto(loteId)}, '${r.tipo}', '${r.natureza ?? "toque"}',
            ${r.quantidade}, ${placas}, ${ciclos}, ${idDaMedida(r.medida)},
            ${texto(r.mesa ? banco.mesas.get(r.mesa) : null)}, ${texto(r.operadora ? await idDaOperadora(r.operadora) : null)},
            '${origem}', ${texto(origem === "tablet" ? tabletId : null)}, ${texto(origem === "rh" ? admin : null)},
            ${texto(r.natureza === "correcao" ? correcaoId : null)}, '${em}')`);
      }
      for (const p of d.pausas) {
        await pg.exec(`
          insert into pausa (id, setor_id, dia, jornada_id, inicio, fim, origem, categoria_id, planejada, encerrada_por)
          values ('${uuid()}', '${setor}', '${d.dia}', '${jornadaId}', '${instanteLocal(d.dia, p.inicio)}',
            '${instanteLocal(d.dia, p.fim)}', 'operador', ${texto(p.categoria)}, ${p.planejada}, 'retomar')`);
      }
    }
  }
  return banco;
}
