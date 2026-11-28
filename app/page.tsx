import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { lerSessao, lerTabletDoAparelho } from "@/lib/auth/acesso";
import { ROTA_SETOR } from "@/lib/dominio/tablets";

// A raiz só redireciona. Sem cookie de tablet, o proxy.ts já mandou para /area ou /entrar;
// chega aqui o aparelho com cookie de tablet, que é conferido no banco (revogado, arquivado ou
// setor trocado pelo admin valem na hora). A leitura de cookie fica atrás do <Suspense>
// (cacheComponents): o logo é a casca estática e o redirect sai no streaming.
export default function Inicio() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center">
          <Logo forma="simbolo" tamanho={96} />
        </main>
      }
    >
      <Redirecionar />
    </Suspense>
  );
}

async function Redirecionar(): Promise<null> {
  const aparelho = await lerTabletDoAparelho();
  if (aparelho?.setorId) redirect(ROTA_SETOR[aparelho.setorId]);
  redirect((await lerSessao()) ? "/area" : "/entrar");
}
