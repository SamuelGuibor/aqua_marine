import { Botao } from "@/components/base";

// Parte do rodapé da Área que depende da sessão e do aparelho (SCRUM-40 CA6 e CA7): o link
// "Admin" (só para o papel admin) e a nota do vínculo deste aparelho.

export type AparelhoDaArea = { nome: string; setorNome: string | null };

export type RodapeDaAreaProps = {
  /** O tablet deste aparelho (cookie de vínculo), ou nulo. */
  aparelho: AparelhoDaArea | null;
  admin: boolean;
};

export function textoDaNota(aparelho: AparelhoDaArea | null): string {
  if (!aparelho) return "Este aparelho ainda não está ligado a um setor";
  return aparelho.setorNome
    ? `Este aparelho é o ${aparelho.nome} · ${aparelho.setorNome}`
    : `Este aparelho é o ${aparelho.nome}`;
}

export function RodapeDaArea({ aparelho, admin }: RodapeDaAreaProps) {
  return (
    <>
      {admin && (
        <Botao href="/admin/tablets" variante="texto" icone="engrenagem" texto={17}>
          Admin
        </Botao>
      )}
      <p className="min-w-0 text-center text-15 leading-snug text-texto-apoio tablet:ml-auto tablet:text-right">
        {textoDaNota(aparelho)}
      </p>
    </>
  );
}

/** Enquanto a sessão e o vínculo são lidos: o lugar da nota guardado, sem o link. */
export function EsqueletoRodape() {
  return (
    <span
      role="status"
      aria-label="Carregando"
      className="mx-auto block h-5 w-72 max-w-full animate-pulse rounded-6 bg-azulejo-botao tablet:ml-auto tablet:mr-0"
    />
  );
}
