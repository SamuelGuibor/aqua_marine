"use client";

import clsx from "clsx";
import { type ReactNode, useMemo, useState } from "react";

import { Botao, CampoTexto, Esqueleto, EstadoErro, Icone, Pilulas } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { NOME_SETOR } from "@/components/base/RotuloSetor";
import { AnelMeta } from "@/components/graficos/AnelMeta";
import { BarraDividida } from "@/components/graficos/BarraDividida";
import { BarrasHorizontais } from "@/components/graficos/BarrasHorizontais";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import { diferencas, type PedidoCorrecao, type TotalAtual, type TotaisCorrigidos } from "@/lib/dominio/correcoes-regras";
import { ddmm, type RegistroDoDia, TIPOS_PERDA_INJ, type TipoPerdaInj } from "@/lib/dominio/desempenho";
import { UNIDADE } from "@/lib/dominio/producao";
import type { SetorId } from "@/lib/dominio/tablets";
import { formatarDataCompleta, formatarDuracao, formatarHora, formatarMedida, formatarNumero, formatarPct, plural } from "@/lib/formatar";
import { cores } from "@/lib/tema/tokens";

import { COR_DO_SETOR } from "./Topo";

// Registro aberto do RH · Desempenho (SCRUM-73): um setor num dia, por cima da tela (painel lateral de 480 no PC, 440
// no tablet; tela cheia no celular, com "‹ Desempenho"). Cabeçalho parado, só o corpo rola. "Corrigir este registro"
// (só Admin) troca o conteúdo pelo formulário: um campo por total que o setor conta, por medida, início e término,
// motivo obrigatório e o resumo "antes → depois"; num registro sem dados o mesmo formulário lança o dia.

export type EstadoDoRegistro =
  | { estado: "carregando" }
  | { estado: "erro" }
  | { estado: "pronto"; registro: RegistroDoDia; podeCorrigir: boolean };

export type RespostaDoSalvar = { ok: true } | { ok: false; erro: string };

export type PainelRegistroProps = {
  /** Setor e dia abertos (`null` = fechado). */
  aberto: { setor: SetorId; dia: string } | null;
  dados: EstadoDoRegistro | null;
  aoFechar: () => void;
  aoTentarDeNovo?: () => void;
  aoSalvar?: (pedido: PedidoCorrecao) => Promise<RespostaDoSalvar>;
  aoMarcarRevisado?: () => Promise<RespostaDoSalvar>;
  /** Galeria: o formulário (e o erro do motivo) começam abertos. */
  formularioInicial?: boolean;
  erroMotivoInicial?: boolean;
};

const SEMANA: Record<string, string> = {
  segunda: "segunda", terça: "terça", quarta: "quarta", quinta: "quinta", sexta: "sexta", sábado: "sábado", domingo: "domingo",
};

const ROTULO_SOLTO = "text-14 font-bold uppercase tracking-[.08em] text-texto-apoio";

function Etiqueta({ children, tom }: { children: ReactNode; tom?: "vazia" }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-14 font-semibold",
        tom === "vazia" ? "border-dashed border-borda-forte text-texto-apoio" : "border-borda bg-fundo text-texto-2",
      )}
    >
      {children}
    </span>
  );
}

function Numeros({ itens }: { itens: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-2.5 tablet:grid-cols-3">
      {itens.map(([r, v]) => (
        <div key={r} className="flex min-w-0 flex-col gap-1 rounded-12 border border-borda bg-fundo px-3 py-2.5">
          <dt className="text-14 text-texto-apoio">{r}</dt>
          <dd className="font-cond text-22 font-extrabold leading-none text-texto">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Bloco({ titulo, apoio, children }: { titulo: string; apoio?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <span className="flex items-baseline justify-between gap-3">
        <h3 className={ROTULO_SOLTO}>{titulo}</h3>
        {apoio && <span className="text-14 text-texto-apoio">{apoio}</span>}
      </span>
      {children}
    </section>
  );
}

const hora = (iso: string | null) => (iso ? formatarHora(iso) : "—");
const n = (v: number | null | undefined, casas = 0) => (v === null || v === undefined ? "—" : formatarNumero(v, casas));
const porHora = (v: number | null) => (v === null ? "—" : `${formatarNumero(v)}/h`);
const segundos = (v: number | null) => (v === null ? "—" : `${formatarNumero(v, 1).replace(/^(\d+)$/, "$1,0")} s`);

/** O conteúdo do registro (sem o formulário). */
function ConteudoRegistro({ r }: { r: RegistroDoDia }) {
  const tempoVisivel = !r.semHorario && r.produtivoMin !== null;
  const unidade = UNIDADE[r.setorId];
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2" data-etiquetas="">
        {r.semDados ? (
          <Etiqueta tom="vazia">sem registro</Etiqueta>
        ) : (
          <>
            {r.semHorario ? (
              <Etiqueta tom="vazia">sem horário</Etiqueta>
            ) : (
              <Etiqueta>
                <Icone nome="relogio" tamanho={16} />
                {hora(r.inicio)} → {hora(r.termino)}
              </Etiqueta>
            )}
            {tempoVisivel && <Etiqueta>{formatarDuracao(r.produtivoMin!)}</Etiqueta>}
            {r.medidas.map((m) => (
              <Etiqueta key={m}>{formatarMedida(m)}</Etiqueta>
            ))}
            {r.origens.map((o) => (
              <Etiqueta key={o}>
                <Icone nome={o.startsWith("Lançado") ? "escudo" : "tablet"} tamanho={16} />
                {o}
              </Etiqueta>
            ))}
          </>
        )}
      </div>

      {r.semDados ? (
        <div className="rounded-16 border-2 border-dashed border-borda-forte px-5 py-8 text-center" data-sem-dados="">
          <p className="font-cond text-28 font-extrabold">Sem dados</p>
          <p className="mt-1 text-15 text-texto-apoio">Nada foi registrado neste dia.</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <AnelMeta
              pct={r.pctMeta}
              tamanho={100}
              cor={COR_DO_SETOR[r.setorId]}
              rotulo={`${NOME_SETOR[r.setorId]}, ${ddmm(r.dia)}: ${formatarNumero(r.valor)} ${unidade} de ${formatarNumero(r.meta)}, ${formatarPct(r.pctMeta, 0)} da meta do dia`}
            />
            <span className="flex min-w-0 flex-col gap-1">
              <span className="flex flex-wrap items-baseline gap-x-2 whitespace-nowrap">
                <b className="font-cond text-60 font-extrabold leading-none">{formatarNumero(r.valor)}</b>
                <span className="font-cond text-28 font-bold text-texto-apoio">/ {formatarNumero(r.meta)}</span>
              </span>
              <span className="text-16 text-texto-2">{unidade}</span>
            </span>
          </div>
          {r.fechadoComZero && (
            <p className={clsx("rounded-12 border px-3.5 py-2.5 text-15", r.paraRevisar ? "border-atencao-borda bg-atencao-fundo text-atencao-claro-2" : "border-borda text-texto-apoio")}>
              {r.paraRevisar ? "Dia fechado com zero: revisar fechamento." : "Dia fechado com zero, já revisado."}
            </p>
          )}
          {r.injetora && <ConteudoInjetora r={r} tempoVisivel={tempoVisivel} />}
          {r.montagem && (
            <>
              <Bloco titulo="POR OPERADORA" apoio={r.montagem.porOperadora.length ? undefined : "sem divisão"}>
                {r.montagem.porOperadora.length ? (
                  <BarrasHorizontais
                    arranjo="composicao"
                    rotulo="Montadas por operadora"
                    linhas={r.montagem.porOperadora.map((o) => ({
                      id: o.nome,
                      nome: o.nome,
                      valor: o.total,
                      extra: formatarPct(r.valor ? Math.round((o.total / r.valor) * 100) : null, 0),
                      cor: COR_DO_SETOR.mon,
                    }))}
                  />
                ) : (
                  <p className="text-15 text-texto-apoio">Sem divisão por operadora neste dia.</p>
                )}
              </Bloco>
              <Numeros
                itens={[
                  ["Área", `${n(r.montagem.areaM2, 1)} m²`],
                  ["Ritmo", porHora(r.montagem.ritmo)],
                  ["Operadoras", n(r.montagem.operadoras)],
                ]}
              />
            </>
          )}
          {r.teste && (
            <>
              <Bloco titulo="RESULTADO" apoio={plural(r.teste.testadas, "testada")}>
                <BarraDividida
                  altura={16}
                  rotulo={`Resultado do teste: ${formatarNumero(r.teste.embaladas)} embaladas e ${formatarNumero(r.teste.defeitos)} defeitos de ${formatarNumero(r.teste.testadas)} testadas`}
                  partes={[
                    { valor: r.teste.embaladas, cor: cores.boa.DEFAULT, rotulo: "embaladas", texto: formatarNumero(r.teste.embaladas) },
                    { valor: r.teste.defeitos, cor: cores.perda.linha, rotulo: "defeitos", texto: formatarNumero(r.teste.defeitos) },
                  ]}
                />
              </Bloco>
              <Numeros
                itens={[
                  ["Testadas", n(r.teste.testadas)],
                  ["Embaladas", n(r.teste.embaladas)],
                  ["Defeitos", n(r.teste.defeitos)],
                  ["% perda", formatarPct(r.teste.perdaPct, 1)],
                  ["Pacotes", n(r.teste.pacotes)],
                  ["Placas/pacote", n(r.teste.placasPorPacote, 1).replace(/^(\d+)$/, "$1,0")],
                  ["Ritmo", porHora(r.semHorario ? null : r.teste.ritmo)],
                  ["Caninho", n(r.teste.caninho)],
                  ["Cabeçote", n(r.teste.cabecote)],
                ]}
              />
            </>
          )}
        </>
      )}

      {r.correcoes.length > 0 && (
        <Bloco titulo="CORREÇÕES">
          <ul className="flex flex-col gap-2.5" data-correcoes="">
            {r.correcoes.map((c) => (
              <li key={c.id} className="flex flex-col gap-1 rounded-12 border border-borda bg-fundo px-3.5 py-3">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-15">
                  <b>{c.tipo === "lancamento" ? "Lançamento" : "Correção"} · {c.usuario}</b>
                  <span className="text-14 text-texto-apoio">
                    {formatarDataCompleta(c.criadoEm)} {formatarHora(c.criadoEm)}
                  </span>
                </span>
                <span className="text-15 text-texto-2">“{c.motivo}”</span>
                {mudancas(c.antes, c.depois).map((m) => (
                  <span key={m} className="text-14 text-texto-apoio">
                    {m}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </Bloco>
      )}
    </div>
  );
}

/** "3 m · boas: 248 → 250". */
export function mudancas(antes: Record<string, unknown> | null, depois: Record<string, unknown> | null): string[] {
  const chaves = [...new Set([...Object.keys(depois ?? {}), ...Object.keys(antes ?? {})])].filter((k) => k !== "total");
  const t = (v: unknown) => (v === null || v === undefined ? "—" : typeof v === "number" ? formatarNumero(v) : String(v));
  if (!chaves.length && (antes?.total !== undefined || depois?.total !== undefined)) return [`total: ${t(antes?.total)} → ${t(depois?.total)}`];
  return chaves.map((k) => `${k === "inicio" ? "início" : k === "termino" ? "término" : k}: ${t(antes?.[k])} → ${t(depois?.[k])}`);
}

function ConteudoInjetora({ r, tempoVisivel }: { r: RegistroDoDia; tempoVisivel: boolean }) {
  const x = r.injetora!;
  return (
    <>
      <Bloco titulo="PLACAS">
        <BarraDividida
          altura={16}
          rotulo={`Placas: ${formatarNumero(x.boas)} boas e ${formatarNumero(x.perdidas)} perdidas`}
          partes={[
            { valor: x.boas, cor: cores.boa.DEFAULT, rotulo: "boas", texto: formatarNumero(x.boas) },
            { valor: x.perdidas, cor: cores.perda.linha, rotulo: "perdidas", texto: formatarNumero(x.perdidas) },
          ]}
        />
      </Bloco>
      {tempoVisivel && (
        <Bloco titulo="TEMPO">
          <BarraDividida
            altura={16}
            rotulo={`Tempo: ${formatarDuracao(r.produtivoMin!)} produtivo e ${formatarDuracao(r.paradoMin ?? 0)} parado`}
            partes={[
              { valor: r.produtivoMin!, cor: cores.acao.selecao, rotulo: "produtivo", texto: formatarDuracao(r.produtivoMin!) },
              { valor: r.paradoMin ?? 0, cor: cores.atencao.DEFAULT, rotulo: "parado", texto: formatarDuracao(r.paradoMin ?? 0) },
            ]}
          />
        </Bloco>
      )}
      {x.porTipo.length > 0 && (
        <Bloco titulo="QUEBRA DE PERDAS">
          <BarrasHorizontais
            rotulo="Quebra de perdas por tipo"
            linhas={x.porTipo.map((p) => ({ id: p.tipo, nome: p.rotulo, valor: p.quantidade, cor: cores.perda.linha }))}
            className="[&>div]:grid-cols-[120px_minmax(0,1fr)_44px_0px] tablet:[&>div]:grid-cols-[132px_minmax(0,1fr)_48px_0px]"
          />
        </Bloco>
      )}
      <Bloco titulo="POR MEDIDA">
        <BarrasHorizontais
          rotulo="Boas por medida"
          linhas={x.porMedida.map((p) => ({
            id: String(p.medida),
            nome: formatarMedida(p.medida, "curta"),
            valor: p.boas,
            extra: plural(p.perdidas, "ruim", "ruins"),
            tomExtra: p.perdidas ? "perda" : "apoio",
            cor: COR_DO_SETOR.inj,
          }))}
        />
      </Bloco>
      <Numeros
        itens={[
          ["Ciclos totais", n(x.ciclos)],
          ["Ciclos vazios", n(x.vazios)],
          ["Ciclos perdidos", n(x.ciclosPerdidos)],
          ["Área", `${n(x.areaM2, 1)} m²`],
          ["Eficiência", formatarPct(x.eficiencia, 1)],
          ["Taxa de erro", formatarPct(x.taxaErro, 1)],
          ["Início", r.semHorario ? "—" : hora(r.inicio)],
          ["Término", r.semHorario ? "—" : hora(r.termino)],
          ["Placas/hora", porHora(x.placasPorHora)],
          ["Ciclos/hora", porHora(x.ciclosPorHora)],
          ["Tempo/placa", segundos(x.tempoPorPlaca)],
          ["Tempo/ciclo", segundos(x.tempoPorCiclo)],
        ]}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Formulário de correção
// ---------------------------------------------------------------------------

const ROTULO_PERDA: Record<TipoPerdaInj, string> = {
  inj_perda_can_total: "Caninho total",
  inj_perda_cab_meio: "Cabeçote meio",
  inj_perda_cab_total: "Cabeçote total",
  inj_perda_can_meio: "Caninho meio",
};

type Valores = Record<string, string>;

/** Os campos do formulário com os valores atuais (chave → texto). */
function valoresIniciais(r: RegistroDoDia): Valores {
  const v: Valores = { inicio: r.semHorario ? "" : r.inicio ? formatarHora(r.inicio) : "", termino: r.semHorario ? "" : r.termino ? formatarHora(r.termino) : "" };
  for (const x of r.totais.inj) {
    v[`inj:${x.medidaId}:boas`] = String(x.boas);
    v[`inj:${x.medidaId}:vazios`] = String(x.vazios);
    for (const t of TIPOS_PERDA_INJ) v[`inj:${x.medidaId}:${t}`] = String(x.perdas[t]);
  }
  for (const x of r.totais.mon) v[`mon:${x.medidaId}:${x.operadoraId ?? "-"}`] = String(x.placas);
  for (const x of r.totais.tes) {
    v[`tes:${x.medidaId}:pacotes`] = String(x.pacotes);
    v[`tes:${x.medidaId}:ppp`] = String(x.placasPorPacote);
    v[`tes:${x.medidaId}:caninho`] = String(x.caninho);
    v[`tes:${x.medidaId}:cabecote`] = String(x.cabecote);
  }
  v.operadoras = r.totais.operadoras === null ? "" : String(r.totais.operadoras);
  return v;
}

const inteiro = (t: string | undefined) => {
  const x = Number((t ?? "").trim() || "0");
  return Number.isInteger(x) && x >= 0 ? x : NaN;
};

/** Os totais atuais como linhas da view (para o resumo "antes → depois"). */
function atuaisDo(r: RegistroDoDia): TotalAtual[] {
  const a: TotalAtual[] = [];
  for (const x of r.totais.inj) {
    a.push({ tipo: "inj_boa2", medidaId: x.medidaId, operadoraId: null, quantidade: x.boas, placas: x.boas });
    a.push({ tipo: "inj_vazio", medidaId: x.medidaId, operadoraId: null, quantidade: x.vazios, placas: 0 });
    for (const t of TIPOS_PERDA_INJ) a.push({ tipo: t, medidaId: x.medidaId, operadoraId: null, quantidade: x.perdas[t], placas: 0 });
  }
  for (const x of r.totais.mon) a.push({ tipo: "mon_placa", medidaId: x.medidaId, operadoraId: x.operadoraId, quantidade: x.placas, placas: x.placas });
  for (const x of r.totais.tes) {
    a.push({ tipo: "tes_pacote", medidaId: x.medidaId, operadoraId: null, quantidade: x.pacotes, placas: x.embaladas });
    a.push({ tipo: "tes_defeito_caninho", medidaId: x.medidaId, operadoraId: null, quantidade: x.caninho, placas: 0 });
    a.push({ tipo: "tes_defeito_cabecote", medidaId: x.medidaId, operadoraId: null, quantidade: x.cabecote, placas: 0 });
  }
  return a;
}

function totaisDoFormulario(r: RegistroDoDia, v: Valores, iniciais: Valores, medidas: readonly number[]): TotaisCorrigidos | null {
  const t: TotaisCorrigidos = {};
  let ok = true;
  const ler = (k: string) => {
    const x = inteiro(v[k]);
    if (Number.isNaN(x)) ok = false;
    return x;
  };
  if (r.setorId === "inj") {
    t.inj = r.totais.inj
      .filter((x) => medidas.includes(x.medidaId))
      .map((x) => ({
        medidaId: x.medidaId,
        boas: ler(`inj:${x.medidaId}:boas`),
        vazios: ler(`inj:${x.medidaId}:vazios`),
        perdas: Object.fromEntries(TIPOS_PERDA_INJ.map((tp) => [tp, ler(`inj:${x.medidaId}:${tp}`)])) as Record<TipoPerdaInj, number>,
      }));
  } else if (r.setorId === "mon") {
    t.mon = r.totais.mon
      .filter((x) => medidas.includes(x.medidaId) || x.operadoraId !== null)
      .map((x) => ({ medidaId: x.medidaId, operadoraId: x.operadoraId, placas: ler(`mon:${x.medidaId}:${x.operadoraId ?? "-"}`) }));
    const ops = (v.operadoras ?? "").trim();
    if (!r.totais.mon.some((x) => x.operadoraId !== null)) t.operadoras = ops ? ler("operadoras") || null : null;
  } else {
    t.tes = r.totais.tes
      .filter((x) => medidas.includes(x.medidaId))
      .map((x) => {
        const mexeu = v[`tes:${x.medidaId}:pacotes`] !== iniciais[`tes:${x.medidaId}:pacotes`] || v[`tes:${x.medidaId}:ppp`] !== iniciais[`tes:${x.medidaId}:ppp`];
        const ppp = ler(`tes:${x.medidaId}:ppp`);
        if (mexeu && (ppp < 1 || ppp > 30)) ok = false;
        return {
          medidaId: x.medidaId,
          pacotes: mexeu ? ler(`tes:${x.medidaId}:pacotes`) : null,
          placasPorPacote: mexeu ? ppp : null,
          caninho: ler(`tes:${x.medidaId}:caninho`),
          cabecote: ler(`tes:${x.medidaId}:cabecote`),
        };
      });
  }
  return ok ? t : null;
}

const ERROS: Record<string, string> = {
  motivo_vazio: "Escreva o motivo da correção.",
  dia_invalido: "Só dá para corrigir dias até ontem.",
  horario_invalido: "Confira o início e o término (o término vem depois do início).",
  sem_mudanca: "Nada mudou: altere algum total ou o horário.",
  sem_saldo: "O estoque desta medida não tem pacotes para tirar.",
  nao_encontrado: "Medida ou registro não encontrado.",
  sem_permissao: "Só a Administração pode corrigir registros.",
  invalido: "Confira os números: só inteiros a partir de zero.",
};

function FormularioCorrecao({
  r,
  aoSalvar,
  erroMotivoInicial,
  idFormulario,
  aoMudarEnviando,
}: {
  r: RegistroDoDia;
  aoSalvar?: (pedido: PedidoCorrecao) => Promise<RespostaDoSalvar>;
  erroMotivoInicial?: boolean;
  idFormulario: string;
  aoMudarEnviando: (b: boolean) => void;
}) {
  const iniciais = useMemo(() => valoresIniciais(r), [r]);
  const metros = (idM: number) => r.medidasDoCadastro.find((m) => m.id === idM)?.metros ?? idM;
  const [v, setV] = useState<Valores>(iniciais);
  const [motivo, setMotivo] = useState("");
  const [erroMotivo, setErroMotivo] = useState(erroMotivoInicial ? ERROS.motivo_vazio : "");
  const [erro, setErro] = useState("");
  const [id] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "00000000-0000-4000-8000-000000000000"));
  const comDados = (m: number) =>
    r.setorId === "inj"
      ? r.totais.inj.some((x) => x.medidaId === m && (x.boas || x.vazios || TIPOS_PERDA_INJ.some((t) => x.perdas[t])))
      : r.setorId === "tes"
        ? r.totais.tes.some((x) => x.medidaId === m && (x.pacotes || x.caninho || x.cabecote))
        : r.totais.mon.some((x) => x.medidaId === m && x.placas);
  const todas = (r.setorId === "inj" ? r.totais.inj : r.setorId === "tes" ? r.totais.tes : r.totais.mon).map((x) => x.medidaId);
  const ids = [...new Set(todas)];
  const [medidas, setMedidas] = useState<number[]>(() => {
    const com = ids.filter(comDados);
    return com.length ? com : ids.slice(0, 1);
  });
  const divisao = r.setorId === "mon" && r.totais.mon.some((x) => x.operadoraId !== null);
  const totais = totaisDoFormulario(r, v, iniciais, medidas);
  const resumo = totais
    ? diferencas(r.setorId, atuaisDo(r), totais, (idM) => formatarMedida(metros(idM), "curta"), (o) =>
        r.totais.mon.find((x) => x.operadoraId === o)?.nome ?? "Operadora",
      )
    : null;
  const mudouHorario = (v.inicio ?? "") !== (iniciais.inicio ?? "") || (v.termino ?? "") !== (iniciais.termino ?? "");
  const mexeEmPacotes = Boolean(resumo?.linhas.some((l) => l.tipo === "tes_pacote"));
  const campo = (k: string, rotulo: string) => (
    <CampoTexto
      key={k}
      rotulo={rotulo}
      inputMode="numeric"
      pattern="[0-9]*"
      value={v[k] ?? ""}
      onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value.replace(/[^\d]/g, "") }))}
      erro={Number.isNaN(inteiro(v[k])) ? "Use um número inteiro." : undefined}
    />
  );

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (!motivo.trim()) {
      setErroMotivo(ERROS.motivo_vazio);
      return;
    }
    if (!totais) {
      setErro(ERROS.invalido);
      return;
    }
    aoMudarEnviando(true);
    try {
      const resposta = await aoSalvar?.({
        id,
        setorId: r.setorId,
        dia: r.dia,
        motivo: motivo.trim(),
        inicio: (v.inicio ?? "").trim() || null,
        termino: (v.termino ?? "").trim() || null,
        totais,
      });
      if (resposta && !resposta.ok) {
        if (resposta.erro === "motivo_vazio") setErroMotivo(ERROS.motivo_vazio);
        else setErro(ERROS[resposta.erro] ?? "Não foi possível salvar. Tente de novo.");
      }
    } catch {
      setErro("Não foi possível salvar. Confira a conexão e tente de novo.");
    } finally {
      aoMudarEnviando(false);
    }
  }

  return (
    <form id={idFormulario} onSubmit={salvar} noValidate className="flex flex-col gap-5" data-formulario-correcao="">
      <p className="text-15 text-texto-2">
        {r.semDados
          ? "Lance o que não foi registrado no tablet. Os números entram como lançamento da Administração."
          : "Os toques originais não mudam: a diferença de cada total entra como correção, com o seu nome e o motivo."}
      </p>
      {erro && (
        <p role="alert" className="rounded-12 border border-perda-borda bg-perda-fundo px-3.5 py-2.5 text-15 text-perda-claro">
          {erro}
        </p>
      )}
      {(r.setorId === "inj" || r.setorId === "tes" || !divisao) && ids.some((m) => !medidas.includes(m)) && (
        <div className="flex flex-col gap-2">
          <span className={ROTULO_SOLTO}>ACRESCENTAR MEDIDA</span>
          <Pilulas
            rotulo="Acrescentar medida"
            opcoes={ids.filter((m) => !medidas.includes(m)).map((m) => ({ valor: String(m), texto: formatarMedida(metros(m), "curta") }))}
            valor={null}
            aoMudar={(m) => setMedidas((x) => [...x, Number(m)].toSorted((a, b) => a - b))}
            altura="toque"
          />
        </div>
      )}
      {r.setorId === "inj" &&
        medidas.map((m) => (
          <fieldset key={m} className="flex flex-col gap-3 rounded-14 border border-borda p-3.5">
            <legend className="px-1 text-15 font-bold">{formatarMedida(metros(m))}</legend>
            {campo(`inj:${m}:boas`, "Boas")}
            {campo(`inj:${m}:vazios`, "Cabeça vazia")}
            {TIPOS_PERDA_INJ.map((t) => campo(`inj:${m}:${t}`, ROTULO_PERDA[t]))}
          </fieldset>
        ))}
      {r.setorId === "mon" && divisao && (
        <fieldset className="flex flex-col gap-3 rounded-14 border border-borda p-3.5">
          <legend className="px-1 text-15 font-bold">Montadas por operadora</legend>
          {r.totais.mon.map((x) =>
            campo(`mon:${x.medidaId}:${x.operadoraId ?? "-"}`, `${x.nome ?? "Sem operadora"} · ${formatarMedida(metros(x.medidaId), "curta")}`),
          )}
        </fieldset>
      )}
      {r.setorId === "mon" && !divisao && (
        <fieldset className="flex flex-col gap-3 rounded-14 border border-borda p-3.5">
          <legend className="px-1 text-15 font-bold">Montadas</legend>
          {medidas.map((m) => campo(`mon:${m}:-`, formatarMedida(metros(m))))}
          {campo("operadoras", "Operadoras")}
        </fieldset>
      )}
      {r.setorId === "tes" &&
        medidas.map((m) => (
          <fieldset key={m} className="flex flex-col gap-3 rounded-14 border border-borda p-3.5">
            <legend className="px-1 text-15 font-bold">{formatarMedida(metros(m))}</legend>
            {campo(`tes:${m}:pacotes`, "Pacotes")}
            {campo(`tes:${m}:ppp`, "Placas por pacote")}
            {campo(`tes:${m}:caninho`, "Defeito de caninho")}
            {campo(`tes:${m}:cabecote`, "Defeito de cabeçote")}
          </fieldset>
        ))}
      <div className="grid grid-cols-2 gap-3">
        <CampoTexto rotulo="Início" type="time" value={v.inicio ?? ""} onChange={(e) => setV((x) => ({ ...x, inicio: e.target.value }))} dica="Em branco = sem horário" />
        <CampoTexto rotulo="Término" type="time" value={v.termino ?? ""} onChange={(e) => setV((x) => ({ ...x, termino: e.target.value }))} />
      </div>
      <CampoTexto
        rotulo="Motivo"
        value={motivo}
        required
        maxLength={500}
        placeholder="Ex.: pacote esquecido no fim do dia"
        onChange={(e) => {
          setMotivo(e.target.value);
          if (e.target.value.trim()) setErroMotivo("");
        }}
        erro={erroMotivo || undefined}
      />
      <section className="flex flex-col gap-2 rounded-14 border border-borda bg-fundo p-3.5" aria-live="polite" data-resumo-correcao="">
        <h3 className={ROTULO_SOLTO}>ANTES → DEPOIS</h3>
        {resumo && (Object.keys(resumo.depois).length > 0 || mudouHorario) ? (
          <ul className="flex flex-col gap-1 text-15">
            {Object.keys(resumo.depois).map((k) => (
              <li key={k}>
                {k}: <b>{formatarNumero(Number(resumo.antes[k]))}</b> → <b>{formatarNumero(Number(resumo.depois[k]))}</b>
              </li>
            ))}
            {mudouHorario && (
              <li>
                horário: <b>{iniciais.inicio || "—"} → {iniciais.termino || "—"}</b> passa a <b>{v.inicio || "—"} → {v.termino || "—"}</b>
              </li>
            )}
          </ul>
        ) : (
          <p className="text-15 text-texto-apoio">Nenhum total mudou ainda.</p>
        )}
        {mexeEmPacotes && (
          <p className="flex items-start gap-2 text-15 text-atencao-claro">
            <Icone nome="alerta" tamanho={18} className="mt-0.5" />A correção de pacotes também muda o estoque.
          </p>
        )}
      </section>
    </form>
  );
}

// ---------------------------------------------------------------------------
// O painel
// ---------------------------------------------------------------------------

export function PainelRegistro({
  aberto,
  dados,
  aoFechar,
  aoTentarDeNovo,
  aoSalvar,
  aoMarcarRevisado,
  formularioInicial = false,
  erroMotivoInicial = false,
}: PainelRegistroProps) {
  const [formulario, setFormulario] = useState(formularioInicial);
  const [enviando, setEnviando] = useState(false);
  const [avisoRevisado, setAvisoRevisado] = useState("");
  const idFormulario = "formulario-correcao";
  const pronto = dados?.estado === "pronto" ? dados : null;
  const r = pronto?.registro ?? null;
  const fechar = () => {
    setFormulario(false);
    aoFechar();
  };

  return (
    <Sobreposicao
      aberta={aberto !== null}
      aoFechar={fechar}
      titulo=""
      forma="painel"
      largura={440}
      className="pc:w-[480px]"
      rotuloVoltar="Desempenho"
      fechaFora={!formulario}
      cabecalho={(idTitulo) =>
        aberto && (
          <header className="flex flex-none items-center gap-2.5 border-b border-borda-nav py-1.5 pl-1.5 pr-3 min-h-[68px] tablet:py-2.5 tablet:pl-5 tablet:pr-3.5" data-cabecalho-registro="">
            <button
              type="button"
              onClick={fechar}
              className={clsx("inline-flex h-[48px] flex-none items-center gap-1 rounded-12 pl-1.5 pr-3 text-16 font-semibold text-acao-claro tablet:hidden", EFEITO_TOQUE)}
            >
              <Icone nome="voltar" tamanho={22} traco={2.5} />
              Desempenho
            </button>
            <h2 id={idTitulo} className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="inline-flex items-center gap-2 text-15 font-bold text-texto-2">
                <i aria-hidden="true" className="inline-block size-3 shrink-0 rounded-3" style={{ background: COR_DO_SETOR[aberto.setor] }} />
                {NOME_SETOR[aberto.setor]}
              </span>
              <span className="flex items-baseline gap-2">
                <span className="font-cond text-30 font-extrabold leading-none tablet:text-36">{ddmm(aberto.dia)}</span>
                <span className="text-16 text-texto-apoio">{SEMANA[diaDaSemanaDe(aberto.dia)]}</span>
              </span>
            </h2>
            <button
              type="button"
              onClick={fechar}
              aria-label="Fechar"
              className={clsx(
                "hidden h-toque min-w-[44px] flex-none items-center justify-center rounded-12 text-texto tablet:inline-flex pc:min-w-[44px]",
                EFEITO_TOQUE,
              )}
            >
              <Icone nome="x" tamanho={24} traco={2.2} />
            </button>
          </header>
        )
      }
      rodape={
        formulario && r ? (
          <>
            <Botao variante="contorno" altura={48} onClick={() => setFormulario(false)} disabled={enviando}>
              Cancelar
            </Botao>
            <Botao variante="primario" altura={48} type="submit" form={idFormulario} disabled={enviando}>
              {enviando ? "Salvando…" : r.semDados ? "Salvar lançamento" : "Salvar correção"}
            </Botao>
          </>
        ) : undefined
      }
      classeCorpo="flex flex-col gap-5"
    >
      {!dados || dados.estado === "carregando" ? (
        <div className="flex flex-col gap-4">
          <Esqueleto forma="linha" quantas={2} rotulo="Carregando o registro" />
          <Esqueleto forma="cartao" className="h-[120px]" rotulo="Carregando o registro" />
          <Esqueleto forma="cartao" className="h-[220px]" rotulo="Carregando o registro" />
        </div>
      ) : dados.estado === "erro" ? (
        <EstadoErro titulo="Não foi possível abrir o registro" aoTentar={aoTentarDeNovo} />
      ) : formulario && r ? (
        <FormularioCorrecao
          key={r.chave}
          r={r}
          idFormulario={idFormulario}
          erroMotivoInicial={erroMotivoInicial}
          aoMudarEnviando={setEnviando}
          aoSalvar={async (p) => {
            const resposta = (await aoSalvar?.(p)) ?? { ok: true as const };
            if (resposta.ok) setFormulario(false);
            return resposta;
          }}
        />
      ) : r ? (
        <>
          <ConteudoRegistro r={r} />
          {avisoRevisado && (
            <p role="status" className="text-15 text-atencao-claro">
              {avisoRevisado}
            </p>
          )}
          {pronto?.podeCorrigir && (
            <div className="flex flex-col gap-2.5 tablet:flex-row">
              <Botao variante="secundario" altura={48} icone="editar" onClick={() => setFormulario(true)} className="tablet:flex-1">
                Corrigir este registro
              </Botao>
              {r.paraRevisar && (
                <Botao
                  variante="atencao"
                  altura={48}
                  icone="check"
                  className="tablet:flex-1"
                  onClick={async () => {
                    const resposta = await aoMarcarRevisado?.();
                    setAvisoRevisado(resposta && !resposta.ok ? "Não foi possível marcar como revisado." : "");
                  }}
                >
                  Marcar como revisado
                </Botao>
              )}
            </div>
          )}
        </>
      ) : null}
    </Sobreposicao>
  );
}

const SEMANA_DO_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const diaDaSemanaDe = (dia: string) => SEMANA_DO_DIA[new Date(`${dia}T12:00:00Z`).getUTCDay()];
