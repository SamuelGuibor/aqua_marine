import { CabecalhoTela, type CabecalhoTelaProps } from "@/components/casca/CabecalhoTela";
import { Botao } from "@/components/base/Botao";
import { estiloDoSetor } from "@/components/casca/cores";

// Cabeçalho de tela na galeria (SCRUM-45), com o miolo vazio de uma casca "miolo que rola" (Mesas,
// Históricos). As telas que o usam (Setores, Mesas, Históricos) entram nos cards delas.

export type VistaCabecalhoTelaProps = Omit<CabecalhoTelaProps, "acoes"> & {
  /** Rótulos de botões de exemplo à direita. */
  acoes?: string[];
};

export function VistaCabecalhoTela({ acoes, ...cabecalho }: VistaCabecalhoTelaProps) {
  const setor = cabecalho.sobretitulo?.setor;
  const estilo = setor ? estiloDoSetor(setor) : undefined;
  return (
    <div className="casca-rola bg-fundo text-texto" style={estilo}>
      <CabecalhoTela
        {...cabecalho}
        acoes={
          acoes?.length
            ? acoes.map((rotulo) => (
                <Botao key={rotulo} variante="secundario" altura={48}>
                  {rotulo}
                </Botao>
              ))
            : undefined
        }
      />
      <main className="casca-rola-miolo flex flex-col px-3 py-3 tablet:px-6 tablet:py-4">
        <div className="flex min-h-[160px] flex-1 items-center justify-center rounded-16 border border-dashed border-borda-forte text-18 font-semibold text-texto-apoio">
          Miolo da tela
        </div>
      </main>
    </div>
  );
}
