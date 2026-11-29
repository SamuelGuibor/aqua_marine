import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";

import { type EstadoDoSetor, estadoDoSetorDaRequisicao } from "@/lib/consultas/setor";
import type { SetorId } from "@/lib/dominio/tablets";

import { OperadorAoVivo } from "./OperadorAoVivo";

// Miolo das páginas /fabrica/injetora e /fabrica/teste-embalagem (SCRUM-49 e SCRUM-56): lê o estado do setor no
// servidor para a primeira pintura sair com os números (sem esqueleto) e entrega ao miolo ao vivo. Entra como
// filho da `TelaDoSetor`, que já conferiu o vínculo ou a sessão (atrás do <Suspense> dela).
// Sem leitura agora, o miolo começa vazio e a primeira consulta do polling preenche.

async function lerEstado(setor: SetorId): Promise<EstadoDoSetor | null> {
  await connection();
  try {
    return await estadoDoSetorDaRequisicao(setor);
  } catch (erro) {
    unstable_rethrow(erro);
    console.error("Tela do setor: falha ao ler o estado do miolo", erro);
    return null;
  }
}

export async function MioloOperadorDoSetor({ setor }: { setor: Extract<SetorId, "inj" | "tes"> }) {
  return <OperadorAoVivo inicial={await lerEstado(setor)} />;
}
