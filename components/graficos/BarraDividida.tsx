import clsx from "clsx";

// Barra dividida em partes (SCRUM-28). Server Component, sem JavaScript.
// Ex.: boas × perdas, tempo ativo × parado × refeição, paradas por motivo. Sem pizza: com 4 ou mais
// partes continua barra. A largura de cada parte é proporcional ao `valor`; a legenda mostra o `texto`
// (número ou palavra), então a cor nunca informa sozinha.

export type ParteDividida = {
  /** Tamanho relativo (as partes são divididas pela soma). */
  valor: number;
  /** Fundo CSS: cor de lib/tema/tokens ou a listra de "Sem motivo" (lib/graficos/cores). */
  cor: string;
  /** Nome da parte: "boas", "parado". */
  rotulo: string;
  /** Número mostrado na legenda: "97,8%", "4h41". Sem ele, a legenda mostra só o nome. */
  texto?: string;
};

export type BarraDivididaProps = {
  partes: ParteDividida[];
  /** Descrição completa para leitor de tela, ex.: "Eficiência da injetora: 97,8% boas, 2,2% perdas". */
  rotulo: string;
  /** 10 (padrão, dentro de cartões pequenos) ou 16 ("lg" do protótipo). */
  altura?: 10 | 16;
  /** Mostra a legenda (quadradinho + número + nome) embaixo. Padrão true. */
  legenda?: boolean;
  className?: string;
};

export function BarraDividida({ partes, rotulo, altura = 10, legenda = true, className }: BarraDivididaProps) {
  const soma = partes.reduce((s, p) => s + (Number.isFinite(p.valor) && p.valor > 0 ? p.valor : 0), 0);
  return (
    <div className={clsx("flex w-full min-w-0 flex-col gap-2", className)}>
      <div
        role="img"
        aria-label={rotulo}
        className={clsx(
          "flex w-full gap-0.5 overflow-hidden rounded-full bg-fundo-trilho",
          altura === 16 ? "h-4" : "h-2.5",
        )}
      >
        {soma > 0 &&
          partes.map((p, i) =>
            p.valor > 0 ? (
              <i
                key={i}
                aria-hidden="true"
                className="block h-full shrink-0"
                style={{ width: `${(p.valor / soma) * 100}%`, background: p.cor }}
              />
            ) : null,
          )}
      </div>
      {legenda && (
        <span aria-hidden="true" className="flex flex-wrap gap-x-[18px] gap-y-1 text-14 text-texto-2">
          {partes.map((p, i) => (
            <span key={i} className="inline-flex items-baseline gap-1.5">
              <i className="inline-block size-2.5 shrink-0 self-center rounded-3" style={{ background: p.cor }} />
              {p.texto && <b className="font-cond text-22 font-extrabold leading-none text-texto">{p.texto}</b>}
              {p.rotulo}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
