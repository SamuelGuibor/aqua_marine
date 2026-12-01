// Estado otimista das telas de setor (SCRUM-49, 54, 56): o número do botão sobe na hora do toque, antes de o
// servidor responder. As operações ainda não refletidas no estado lido são aplicadas por cima dele, com as
// mesmas contas da porta de escrita (lib/dominio/lotes.ts `contaDoToque`). Puro: sem rede nem relógio.
// Quando a leitura seguinte já traz a operação (a versão do setor passou da devolvida pelo sync), ela sai
// da lista e o número passa a ser o do servidor.
import { CICLOS, type TipoInjetora } from "../dominio/injetora";
import { TIPOS_QUE_CONTAM, type TipoRegistro } from "../dominio/producao";
import type { EstadoDoSetor, RegistroRecente, TotalPorTipo } from "../consultas/setor";
import type { ItemFila } from "../validacao/sync";

/** Operação enviada (ou a enviar) que a leitura do setor ainda não trouxe. */
export type Pendente = {
  item: ItemFila;
  /** Versão do setor devolvida pelo sync que aplicou a operação; `null` = ainda não respondido. */
  versaoAplicada: string | null;
  /** Placas que o −1 de pacote devolve (as do último pacote), para a conta otimista. */
  placas?: number;
};

/** Placas e ciclos gravados no toque, com o sinal (igual a `contaDoToque` do servidor). */
export function contaOtimista(tipo: TipoRegistro, quantidade: number, placasNoPacote?: number) {
  if (tipo.startsWith("inj_")) {
    const conta = tipo === "inj_boa2" || tipo === "inj_boa1";
    return { placas: conta ? quantidade : 0, ciclos: quantidade * (CICLOS[tipo as TipoInjetora] ?? 0) };
  }
  if (tipo === "mon_placa") return { placas: quantidade, ciclos: 0 };
  if (tipo === "tes_pacote") return { placas: quantidade * (placasNoPacote ?? 0), ciclos: 0 };
  return { placas: 0, ciclos: 0 };
}

/** `AAAA-MM-DD:n` → [dia, n] para comparar versões do setor. */
function partesDaVersao(v: string): [string, number] {
  // `dia:n`, com `:prazo` e `~assinatura` opcionais no fim (lib/consultas/setor.ts): só `dia` e `n` contam.
  const [dia, n] = v.split(":");
  return [dia ?? "", Number.parseInt(n ?? "0", 10) || 0];
}

/** A leitura `atual` já contém o que o sync aplicou na versão `aplicada`. */
export function versaoAlcancou(atual: string, aplicada: string): boolean {
  const [da, na] = partesDaVersao(atual);
  const [dp, np] = partesDaVersao(aplicada);
  if (da !== dp) return da > dp;
  return na >= np;
}

/** Tira da lista o que a leitura já trouxe. */
export function pendentesRestantes(estado: EstadoDoSetor | null, pendentes: readonly Pendente[]): Pendente[] {
  if (!estado) return [...pendentes];
  return pendentes.filter((p) => p.versaoAplicada === null || !versaoAlcancou(estado.versao, p.versaoAplicada));
}

function somarTotal(lista: TotalPorTipo[], tipo: TipoRegistro, q: number, placas: number, ciclos: number) {
  const t = lista.find((x) => x.tipo === tipo);
  if (t) {
    t.quantidade += q;
    t.placas += placas;
    t.ciclos += ciclos;
  } else {
    lista.push({ tipo, quantidade: q, placas, ciclos });
  }
}

function somarEstoque(e: EstadoDoSetor, medidaId: number, pacotes: number) {
  const linha = e.estoque?.porMedida.find((m) => m.medidaId === medidaId);
  if (linha) linha.pacotes = (linha.pacotes ?? 0) + pacotes;
}

function somarMontagem(
  e: EstadoDoSetor,
  mesaId: string,
  operadoraId: string | null,
  operadoraNome: string | null,
  medidaId: number,
  placas: number,
  em: string,
) {
  if (!e.producaoMontagem) return;
  const linha = e.producaoMontagem.find(
    (l) => l.mesaId === mesaId && l.operadoraId === operadoraId && l.medidaId === medidaId,
  );
  if (linha) {
    linha.placas += placas;
    linha.ultimoEm = em;
  } else {
    e.producaoMontagem.push({ mesaId, operadoraId, operadoraNome, medidaId, placas, ultimoEm: em });
  }
}

/** Último pacote do lote ainda não estornado (o −1 de pacote devolve as placas dele). */
export function ultimoPacoteNaoEstornado(registros: readonly RegistroRecente[], loteId: string | null): RegistroRecente | null {
  const estornados = new Set(registros.filter((r) => r.estornaId).map((r) => r.estornaId));
  return (
    registros.find(
      (r) => r.tipo === "tes_pacote" && r.natureza === "toque" && r.loteId === loteId && !estornados.has(r.id),
    ) ?? null
  );
}

/**
 * O estado lido com as operações pendentes aplicadas por cima. Não muda `estado`.
 * `agora` é a hora do toque (ISO) usada nos registros sintéticos sem `ocorridoEm` próprio.
 */
export function aplicarPendentes(estado: EstadoDoSetor, pendentes: readonly Pendente[]): EstadoDoSetor {
  if (pendentes.length === 0) return estado;
  const e: EstadoDoSetor = structuredClone(estado);
  const contam = TIPOS_QUE_CONTAM[e.setorId];

  for (const { item, placas: placasDoPendente } of pendentes) {
    switch (item.tipo) {
      case "registro": {
        const d = item.dados;
        let placas: number;
        let ciclos: number;
        let estornaId: string | null = null;
        if (d.tipoRegistro === "tes_pacote" && d.quantidade < 0) {
          const alvo = ultimoPacoteNaoEstornado(e.ultimosRegistros, e.lote?.id ?? null);
          placas = -(placasDoPendente ?? alvo?.placas ?? 0);
          ciclos = 0;
          estornaId = alvo?.id ?? null;
        } else {
          ({ placas, ciclos } = contaOtimista(d.tipoRegistro, d.quantidade, d.placasNoPacote));
        }
        const mesa = d.mesaId ? e.mesas?.find((m) => m.id === d.mesaId) : undefined;
        const medidaId = mesa?.medidaId ?? e.lote?.medidaId ?? d.medidaId;
        const loteId = e.lote ? e.lote.id : null;
        e.ultimosRegistros.unshift({
          id: d.registroId,
          tipo: d.tipoRegistro,
          natureza: d.natureza,
          quantidade: d.quantidade,
          placas,
          ciclos,
          medidaId,
          loteId,
          mesaId: d.mesaId ?? null,
          operadoraId: mesa?.operadoraId ?? null,
          origem: "tablet",
          estornaId,
          ocorridoEm: item.ocorridoEm,
        });
        somarTotal(e.totais.porTipo, d.tipoRegistro, d.quantidade, placas, ciclos);
        const linha = e.totais.porTipoEMedida.find((l) => l.tipo === d.tipoRegistro && l.medidaId === medidaId);
        if (linha) {
          linha.quantidade += d.quantidade;
          linha.placas += placas;
          linha.ciclos += ciclos;
        } else {
          e.totais.porTipoEMedida.push({ tipo: d.tipoRegistro, medidaId, quantidade: d.quantidade, placas, ciclos });
        }
        if (e.lote) somarTotal(e.lote.totais, d.tipoRegistro, d.quantidade, placas, ciclos);
        if (contam.includes(d.tipoRegistro)) e.totais.valor += placas;
        if (mesa) {
          mesa.quantidade += d.quantidade;
          mesa.quantidadeOperadora += d.quantidade;
          if (d.quantidade > 0) mesa.ultimoEm = item.ocorridoEm;
          somarMontagem(e, mesa.id, mesa.operadoraId, mesa.operadoraNome, medidaId, placas, item.ocorridoEm);
        }
        if (d.tipoRegistro === "tes_pacote") somarEstoque(e, medidaId, d.quantidade);
        if (d.quantidade > 0 || !e.totais.ultimoEm) e.totais.ultimoEm = item.ocorridoEm;
        e.totais.primeiroEm ??= item.ocorridoEm;
        if (e.situacao === "sem_producao" || e.situacao === "fechado") e.situacao = "rodando";
        // O toque conta e encerra a pausa aberta (SCRUM-47); a contagem do aviso recomeça nele.
        if (d.natureza === "toque") {
          if (e.situacao === "pausado" || e.situacao === "parado_sem_motivo") {
            e.situacao = "rodando";
            e.parada = null;
          }
          e.atividade = { ...e.atividade, ultimoRegistroEm: item.ocorridoEm, ultimaAtividadeEm: item.ocorridoEm };
        }
        if (e.jornada?.fechadaEm) e.jornada = { ...e.jornada, fechadaEm: null, fechamento: null };
        break;
      }
      case "registro.desfazer": {
        const alvo = e.ultimosRegistros.find((r) => r.id === item.dados.alvoId);
        if (!alvo) break;
        const mesa = alvo.mesaId ? e.mesas?.find((m) => m.id === alvo.mesaId) : undefined;
        e.ultimosRegistros.unshift({
          ...alvo,
          id: item.dados.registroId,
          natureza: "desfazer",
          quantidade: -alvo.quantidade,
          placas: -alvo.placas,
          ciclos: -alvo.ciclos,
          estornaId: alvo.id,
          ocorridoEm: item.ocorridoEm,
        });
        somarTotal(e.totais.porTipo, alvo.tipo, -alvo.quantidade, -alvo.placas, -alvo.ciclos);
        const linha = e.totais.porTipoEMedida.find((l) => l.tipo === alvo.tipo && l.medidaId === alvo.medidaId);
        if (linha) {
          linha.quantidade -= alvo.quantidade;
          linha.placas -= alvo.placas;
          linha.ciclos -= alvo.ciclos;
        }
        if (e.lote && alvo.loteId === e.lote.id) somarTotal(e.lote.totais, alvo.tipo, -alvo.quantidade, -alvo.placas, -alvo.ciclos);
        if (contam.includes(alvo.tipo)) e.totais.valor -= alvo.placas;
        if (mesa) {
          mesa.quantidade -= alvo.quantidade;
          mesa.quantidadeOperadora -= alvo.quantidade;
          somarMontagem(e, mesa.id, alvo.operadoraId, mesa.operadoraNome, alvo.medidaId, -alvo.placas, item.ocorridoEm);
        }
        if (alvo.tipo === "tes_pacote") somarEstoque(e, alvo.medidaId, -alvo.quantidade);
        break;
      }
      case "lote.fechar": {
        if (!e.lote || e.lote.id !== item.dados.loteId) break;
        e.loteAnterior = {
          id: e.lote.id,
          medidaId: e.lote.medidaId,
          sequencia: e.lote.sequencia,
          fechadoEm: item.ocorridoEm,
          motivo: e.lote.medidaId === item.dados.novaMedidaId ? "manual" : "troca_medida",
        };
        e.lote = {
          id: item.dados.novoLoteId,
          dia: e.dia,
          medidaId: item.dados.novaMedidaId,
          sequencia: e.lote.sequencia + 1,
          abertoEm: item.ocorridoEm,
          totais: [],
        };
        e.lotesHoje += 1;
        break;
      }
      case "lote.medida": {
        if (e.lote && e.lote.id === item.dados.loteId) e.lote = { ...e.lote, medidaId: item.dados.medidaId };
        break;
      }
      case "lote.reabrir": {
        const ant = e.loteAnterior;
        if (!ant || ant.id !== item.dados.loteId) break;
        if (e.lote && e.lote.totais.some((t) => t.quantidade !== 0)) break;
        e.lote = {
          id: ant.id,
          dia: e.dia,
          medidaId: ant.medidaId,
          sequencia: ant.sequencia,
          abertoEm: e.lote?.abertoEm ?? ant.fechadoEm,
          // Os totais do lote reaberto chegam na leitura seguinte.
          totais: [],
        };
        e.loteAnterior = null;
        if (e.lotesHoje > ant.sequencia) e.lotesHoje = ant.sequencia;
        if (e.jornada?.fechadaEm) {
          e.jornada = { ...e.jornada, fechadaEm: null, fechamento: null };
          if (e.situacao === "fechado") e.situacao = "rodando";
        }
        break;
      }
      case "jornada.reabrir": {
        if (!e.jornada?.fechadaEm) break;
        e.jornada = { ...e.jornada, fechadaEm: null, fechamento: null, fechadaComZero: false };
        if (e.situacao === "fechado") e.situacao = e.totais.ultimoEm ? "rodando" : "sem_producao";
        break;
      }
      case "pausa.iniciar": {
        const d = item.dados;
        const cat = e.config.pausas.find((c) => c.id === d.categoriaId);
        const motivo = cat?.motivos.find((m) => m.id === d.motivoId) ?? null;
        // Aviso respondido: retroativa à última atividade, como o servidor grava.
        const desde =
          d.origem === "aviso_respondido" ? (e.atividade.ultimaAtividadeEm ?? item.ocorridoEm) : item.ocorridoEm;
        e.situacao = "pausado";
        e.parada = {
          tipo: "pausado",
          id: d.pausaId,
          categoria: cat?.nome ?? d.categoriaId,
          motivo: motivo?.nome ?? null,
          desde,
          planejada: cat?.planejada ?? false,
        };
        break;
      }
      case "pausa.encerrar":
      case "aviso.dispensar": {
        if (item.tipo === "pausa.encerrar" && e.parada?.tipo === "pausado" && e.parada.id && e.parada.id !== item.dados.pausaId) {
          break;
        }
        if (e.situacao === "pausado" || e.situacao === "parado_sem_motivo") {
          e.situacao = e.totais.ultimoEm ? "rodando" : "sem_producao";
          e.parada = null;
        }
        e.atividade = { ...e.atividade, ultimaAtividadeEm: item.ocorridoEm };
        break;
      }
      case "jornada.fechar": {
        e.situacao = "fechado";
        e.jornada = {
          id: e.jornada?.id ?? "",
          abertaEm: e.jornada?.abertaEm ?? null,
          fechadaEm: item.ocorridoEm,
          fechamento: "manual",
          fechadaComZero: e.totais.valor === 0,
          semHorario: e.jornada?.semHorario ?? false,
        };
        break;
      }
    }
  }
  return e;
}
