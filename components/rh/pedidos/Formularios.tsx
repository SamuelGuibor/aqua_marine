"use client";

import clsx from "clsx";
import { type ReactNode, useState } from "react";

import { Botao, CampoTexto, Icone, Selecao } from "@/components/base";
import { EFEITO_TOQUE } from "@/components/base/estilos";
import { Sobreposicao } from "@/components/sobreposicao/Sobreposicao";
import type { MedidaDoEstoque, OPDoPedido } from "@/lib/consultas/pedidos";
import { formatarMedida, formatarNumero, plural } from "@/lib/formatar";

import { type AcoesPedidos, type Campo, lerInteiro, mensagemDoErro, novoIdem, type ResultadoPedidos } from "./acoes";

// Formulários de Pedidos e estoque (não desenhados no protótipo; padrão dos cards): Nova OP / Editar (SCRUM-75),
// Definir mínimos (SCRUM-74) e Ajustar estoque (SCRUM-76). Painel lateral de 480 px no PC, 440 no tablet, tela
// cheia no celular com "‹ Pedidos"; rodapé fixo com os botões e o corpo rolando por dentro. O `idem` nasce quando o
// formulário abre e vai junto em cada envio; enquanto um envio corre, "Salvar" fica desabilitado.

export const PAINEL = { forma: "painel" as const, largura: 440 as const, className: "pc:w-[480px]", rotuloVoltar: "Pedidos" };

type Erros = Partial<Record<Campo, string>>;

/** Envio com o botão travado e o erro do servidor no campo certo. */
function useEnvio(aoTerminar: () => void) {
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  async function enviar(fazer: () => Promise<ResultadoPedidos>) {
    if (enviando) return;
    setEnviando(true);
    try {
      const r = await fazer();
      if (r.ok) {
        setErros({});
        aoTerminar();
      } else {
        const m = mensagemDoErro(r.erro);
        setErros({ [m.campo]: m.texto });
      }
    } catch {
      setErros({ geral: "Não foi possível salvar. Confira a conexão e tente de novo." });
    } finally {
      setEnviando(false);
    }
  }
  return { enviando, erros, setErros, enviar };
}

export function ErroGeral({ texto }: { texto?: string }) {
  if (!texto) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-10 border border-perda-borda bg-perda-fundo px-3 py-2.5 text-15 text-perda-claro">
      <Icone nome="alerta" tamanho={18} className="mt-0.5" />
      {texto}
    </p>
  );
}

const CAMPO = { altura: "toque" as const };

// ---------------------------------------------------------------------------
// Nova OP / Editar
// ---------------------------------------------------------------------------

export type FormularioOPProps = {
  aberta: boolean;
  /** Sem OP = Nova OP. */
  op: OPDoPedido | null;
  medidas: readonly Pick<MedidaDoEstoque, "id" | "comprimentoM">[];
  /** Medida sugerida na Nova OP (a do filtro da tela). */
  medidaInicial?: number | null;
  acoes: Pick<AcoesPedidos, "criarOP" | "editarOP" | "cancelarOP">;
  aoFechar: () => void;
  /** Depois de salvar (recarregar a tela). */
  aoSalvar: () => void;
};

export function FormularioOP(props: FormularioOPProps) {
  const { aberta, op, aoFechar } = props;
  return (
    <Sobreposicao
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={op ? `Editar ${op.codigo}` : "Nova OP"}
      fechaFora={false}
      {...PAINEL}
      classeCorpo="flex flex-col gap-4"
    >
      {aberta && <CorpoFormularioOP key={op?.id ?? "nova"} {...props} />}
    </Sobreposicao>
  );
}

function CorpoFormularioOP({ op, medidas, medidaInicial, acoes, aoFechar, aoSalvar }: FormularioOPProps) {
  const [idem] = useState(() => op?.id ?? novoIdem());
  const [cliente, setCliente] = useState(op?.cliente ?? "");
  const [medidaId, setMedidaId] = useState<string>(
    op ? String(op.medidaId) : medidaInicial ? String(medidas.find((m) => m.comprimentoM === medidaInicial)?.id ?? "") : "",
  );
  const [pacotes, setPacotes] = useState(op ? String(op.pedidos) : "");
  const [entrega, setEntrega] = useState(op?.dataEntrega ?? "");
  const [obs, setObs] = useState(op?.observacao ?? "");
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const { enviando, erros, setErros, enviar } = useEnvio(() => {
    aoSalvar();
    aoFechar();
  });

  function salvar() {
    const n = lerInteiro(pacotes);
    const novos: Erros = {};
    if (!medidaId) novos.medida = "Escolha a medida.";
    if (n === null || n <= 0) novos.pacotes = "Informe um número inteiro maior que zero.";
    if (Object.keys(novos).length) return setErros(novos);
    const dados = {
      id: idem,
      cliente: cliente.trim() || null,
      medidaId: Number(medidaId),
      pedidos: n as number,
      dataEntrega: entrega || null,
      observacao: obs.trim() || null,
    };
    void enviar(() => (op ? acoes.editarOP(dados) : acoes.criarOP(dados)));
  }

  const comExpedicao = (op?.expedidos ?? 0) > 0;
  return (
    <>
      <ErroGeral texto={erros.geral} />
      <CampoTexto rotulo="Cliente (opcional)" value={cliente} onChange={(e) => setCliente(e.target.value)} maxLength={500} placeholder="Sem cliente" {...CAMPO} />
      <Selecao
        rotulo="Medida"
        vazio="Escolha a medida"
        value={medidaId}
        onChange={(e) => setMedidaId(e.target.value)}
        disabled={comExpedicao}
        dica={comExpedicao ? "A medida não muda depois de uma expedição." : undefined}
        erro={erros.medida}
        opcoes={medidas.map((m) => ({ valor: String(m.id), texto: formatarMedida(m.comprimentoM, "longa") }))}
        altura="toque"
      />
      <CampoTexto
        rotulo="Pacotes pedidos"
        inputMode="numeric"
        value={pacotes}
        onChange={(e) => setPacotes(e.target.value)}
        erro={erros.pacotes}
        {...CAMPO}
      />
      <CampoTexto rotulo="Data de entrega (opcional)" type="date" value={entrega} onChange={(e) => setEntrega(e.target.value)} erro={erros.data} {...CAMPO} />
      <CampoTexto rotulo="Observação (opcional)" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} {...CAMPO} />
      {op && !comExpedicao && (
        <div className="flex flex-col gap-2 rounded-12 border border-borda p-3">
          {confirmarCancelar ? (
            <>
              <p className="text-15 text-texto-2">
                Cancelar {op.codigo}? A reserva de {plural(op.reservados, "pacote")} volta para o disponível. A OP não é excluída.
              </p>
              <div className="flex flex-wrap gap-2">
                <Botao variante="contorno" onClick={() => setConfirmarCancelar(false)} disabled={enviando}>
                  Voltar
                </Botao>
                <Botao variante="perigo" carregando={enviando} onClick={() => void enviar(() => acoes.cancelarOP(op.id))}>
                  Cancelar a OP
                </Botao>
              </div>
            </>
          ) : (
            <Botao variante="perigo" icone="x" onClick={() => setConfirmarCancelar(true)}>
              Cancelar esta OP
            </Botao>
          )}
        </div>
      )}
      <Rodape>
        <Botao variante="contorno" onClick={aoFechar}>
          Voltar
        </Botao>
        <Botao variante="primario" carregando={enviando} onClick={salvar}>
          {op ? "Salvar alterações" : "Criar OP"}
        </Botao>
      </Rodape>
    </>
  );
}

/** Botões fixos no pé do formulário (dentro do corpo, colados embaixo). */
export function Rodape({ children }: { children: ReactNode }) {
  return (
    <div
      data-rodape-form=""
      className={clsx(
        "sticky bottom-0 -mx-4 -mb-4 mt-auto flex gap-2.5 border-t border-borda-nav bg-nav px-4 pb-4 pt-3",
        "tablet:-mx-5 tablet:-mb-6 tablet:justify-end tablet:px-5 tablet:py-3.5",
        "[&>*]:min-w-0 [&>*]:flex-1 tablet:[&>*]:flex-none",
      )}
    >
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Definir mínimos (SCRUM-74)
// ---------------------------------------------------------------------------

export function PainelMinimos({
  aberto,
  medidas,
  acoes,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  medidas: readonly Pick<MedidaDoEstoque, "id" | "comprimentoM" | "minimo" | "disponivel">[];
  acoes: Pick<AcoesPedidos, "definirMinimos">;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  return (
    <Sobreposicao aberta={aberto} aoFechar={aoFechar} titulo="Definir mínimos" fechaFora={false} {...PAINEL} classeCorpo="flex flex-col gap-4">
      {aberto && <CorpoMinimos medidas={medidas} acoes={acoes} aoFechar={aoFechar} aoSalvar={aoSalvar} />}
    </Sobreposicao>
  );
}

function CorpoMinimos({
  medidas,
  acoes,
  aoFechar,
  aoSalvar,
}: {
  medidas: readonly Pick<MedidaDoEstoque, "id" | "comprimentoM" | "minimo" | "disponivel">[];
  acoes: Pick<AcoesPedidos, "definirMinimos">;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const [valores, setValores] = useState<Record<number, string>>(() =>
    Object.fromEntries(medidas.map((m) => [m.id, m.minimo === null ? "" : String(m.minimo)])),
  );
  const [invalidos, setInvalidos] = useState<number[]>([]);
  const { enviando, erros, enviar } = useEnvio(() => {
    aoSalvar();
    aoFechar();
  });

  function salvar() {
    const ruins = medidas.filter((m) => {
      const v = valores[m.id]?.trim() ?? "";
      const n = lerInteiro(v);
      return v !== "" && (n === null || n < 0);
    });
    setInvalidos(ruins.map((m) => m.id));
    if (ruins.length) return;
    const porMedida = medidas.map((m) => {
      const v = valores[m.id]?.trim() ?? "";
      return { medidaId: m.id, minimo: v === "" ? null : (lerInteiro(v) as number) };
    });
    void enviar(() => acoes.definirMinimos({ porMedida }));
  }

  return (
    <>
      <p className="text-15 text-texto-2">Em pacotes. Abaixo do mínimo, a coluna da medida fica âmbar. Vazio = sem mínimo.</p>
      <ErroGeral texto={erros.geral ?? erros.pacotes} />
      {medidas.map((m) => (
        <CampoTexto
          key={m.id}
          rotulo={`Mínimo de ${formatarMedida(m.comprimentoM, "longa")}`}
          dica={`disponível agora: ${plural(m.disponivel, "pacote")}`}
          inputMode="numeric"
          value={valores[m.id] ?? ""}
          onChange={(e) => setValores((v) => ({ ...v, [m.id]: e.target.value }))}
          erro={invalidos.includes(m.id) ? "Informe um número inteiro, zero ou maior." : undefined}
          placeholder="sem mínimo"
          {...CAMPO}
        />
      ))}
      <Rodape>
        <Botao variante="contorno" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao variante="primario" carregando={enviando} onClick={salvar}>
          Salvar mínimos
        </Botao>
      </Rodape>
    </>
  );
}

// ---------------------------------------------------------------------------
// Ajustar estoque (SCRUM-76)
// ---------------------------------------------------------------------------

export function PainelAjuste({
  aberto,
  medidas,
  medidaInicial,
  acoes,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  medidas: readonly Pick<MedidaDoEstoque, "id" | "comprimentoM" | "fisico" | "movimentos">[];
  medidaInicial?: number | null;
  acoes: Pick<AcoesPedidos, "ajustarEstoque">;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  return (
    <Sobreposicao aberta={aberto} aoFechar={aoFechar} titulo="Ajustar estoque" fechaFora={false} {...PAINEL} classeCorpo="flex flex-col gap-4">
      {aberto && <CorpoAjuste medidas={medidas} medidaInicial={medidaInicial} acoes={acoes} aoFechar={aoFechar} aoSalvar={aoSalvar} />}
    </Sobreposicao>
  );
}

function BotaoPasso({ rotulo, icone, aoTocar }: { rotulo: string; icone: "mais" | "menos"; aoTocar: () => void }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      onClick={aoTocar}
      className={clsx(
        "inline-flex h-[48px] w-[48px] flex-none items-center justify-center rounded-12 border border-borda-controle bg-azulejo-botao tablet:h-[44px] tablet:w-[44px]",
        EFEITO_TOQUE,
      )}
    >
      <Icone nome={icone} tamanho={22} />
    </button>
  );
}

function CorpoAjuste({
  medidas,
  medidaInicial,
  acoes,
  aoFechar,
  aoSalvar,
}: {
  medidas: readonly Pick<MedidaDoEstoque, "id" | "comprimentoM" | "fisico" | "movimentos">[];
  medidaInicial?: number | null;
  acoes: Pick<AcoesPedidos, "ajustarEstoque">;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const [idem] = useState(novoIdem);
  const [medidaId, setMedidaId] = useState(String(medidas.find((m) => m.comprimentoM === medidaInicial)?.id ?? medidas[0]?.id ?? ""));
  const [pacotes, setPacotes] = useState("");
  const [placas, setPlacas] = useState("");
  const [placasMexidas, setPlacasMexidas] = useState(false);
  const [motivo, setMotivo] = useState("");
  const { enviando, erros, setErros, enviar } = useEnvio(() => {
    aoSalvar();
    aoFechar();
  });

  const medida = medidas.find((m) => String(m.id) === medidaId);
  const n = lerInteiro(pacotes);
  const mudarPacotes = (texto: string) => {
    setPacotes(texto);
    const v = lerInteiro(texto);
    if (!placasMexidas) setPlacas(v === null ? "" : String(v * 10));
  };
  const passo = (d: number) => mudarPacotes(String((n ?? 0) + d));

  function salvar() {
    const p = lerInteiro(placas);
    if (n === null || n === 0) return setErros({ pacotes: "Informe quantos pacotes entram (+) ou saem (−)." });
    if (p === null || p * n < 0) return setErros({ pacotes: "As placas acompanham o sinal dos pacotes." });
    if (medida && medida.fisico + n < 0) return setErros({ pacotes: "Estoque não pode ficar negativo" });
    void enviar(() => acoes.ajustarEstoque({ id: idem, medidaId: Number(medidaId), pacotes: n, placas: p, motivo }));
  }

  const inicial = medida && medida.movimentos === 0 && (n ?? 0) > 0;
  return (
    <>
      <p className="text-15 text-texto-2">
        Para corrigir o saldo quando a contagem física não bate, ou carregar o saldo inicial de uma medida. Não se desfaz: um erro se
        corrige com outro ajuste.
      </p>
      <ErroGeral texto={erros.geral} />
      <Selecao
        rotulo="Medida"
        value={medidaId}
        onChange={(e) => setMedidaId(e.target.value)}
        erro={erros.medida}
        opcoes={medidas.map((m) => ({ valor: String(m.id), texto: formatarMedida(m.comprimentoM, "longa") }))}
        dica={medida ? (medida.movimentos === 0 ? "sem dados: o ajuste positivo vira o saldo inicial" : `estoque agora: ${plural(medida.fisico, "pacote")}`) : undefined}
        altura="toque"
      />
      <div className="flex flex-col gap-1.5">
        <div className="flex items-end gap-2">
          <BotaoPasso rotulo="Tirar 1 pacote" icone="menos" aoTocar={() => passo(-1)} />
          <CampoTexto
            rotulo="Pacotes (+ entra, − sai)"
            inputMode="text"
            value={pacotes}
            onChange={(e) => mudarPacotes(e.target.value)}
            erro={erros.pacotes}
            className="min-w-0 flex-1"
            placeholder="ex.: 384 ou -2"
            {...CAMPO}
          />
          <BotaoPasso rotulo="Pôr 1 pacote" icone="mais" aoTocar={() => passo(1)} />
        </div>
      </div>
      <CampoTexto
        rotulo="Placas correspondentes"
        dica="Preenchido com pacotes × 10; mude se os pacotes tiverem outra quantidade."
        inputMode="text"
        value={placas}
        onChange={(e) => {
          setPlacasMexidas(true);
          setPlacas(e.target.value);
        }}
        {...CAMPO}
      />
      <CampoTexto
        rotulo="Motivo"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        maxLength={500}
        erro={erros.motivo}
        placeholder="ex.: contagem do fim do mês"
        {...CAMPO}
      />
      {inicial && <p className="text-15 text-texto-apoio">Fica registrado como saldo inicial de {formatarMedida(medida.comprimentoM, "curta")}.</p>}
      <Rodape>
        <Botao variante="contorno" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao variante="primario" carregando={enviando} disabled={!motivo.trim()} onClick={salvar}>
          Salvar ajuste
        </Botao>
      </Rodape>
      {n !== null && n !== 0 && medida && (
        <span className="sr-only" aria-live="polite">
          {`${n > 0 ? "Entram" : "Saem"} ${formatarNumero(Math.abs(n))} pacotes de ${formatarMedida(medida.comprimentoM, "curta")}`}
        </span>
      )}
    </>
  );
}
