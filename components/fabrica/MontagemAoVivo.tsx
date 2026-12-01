"use client";

import { useEffect, useState } from "react";

import { useModoSetor } from "@/components/casca/ModoSetor";
import { MioloMontagem } from "@/components/vistas/VistaMontagem";
import { novoId, textoDaRejeicao, useSetorAoVivo } from "@/hooks/useSetorAoVivo";
import type { EstadoDoSetor } from "@/lib/consultas/setor";

// Miolo da Montagem ao vivo (SCRUM-54): começa com o estado lido no servidor e consulta /api/tablet/estado a cada
// 2 s (o número sobe quando outro aparelho ou o botão contar). +1, −1 e Fechar dia vão pelo sync com escrita
// otimista: o número muda na hora. O servidor copia a operadora e a medida da mesa no registro.

/** Relógio do aparelho para o ritmo e a previsão andarem entre as leituras; `undefined` na 1ª pintura. */
function useAgora(intervaloMs: number): string | undefined {
  const [agora, setAgora] = useState<string | undefined>(undefined);
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date().toISOString()), intervaloMs);
    return () => clearInterval(t);
  }, [intervaloMs]);
  return agora;
}

export function MontagemAoVivo({ inicial }: { inicial: EstadoDoSetor | null }) {
  const { somenteLeitura } = useModoSetor();
  const { estado, enviar, rejeicao, erro } = useSetorAoVivo("mon", 2_000, { inicial, somenteLeitura });
  const agora = useAgora(15_000);

  if (!estado) {
    return (
      <div
        role={erro ? "alert" : "status"}
        className="flex min-h-[200px] flex-1 items-center justify-center rounded-22 border border-dashed border-setor-mon-borda-tracejada p-6 text-center text-18 font-semibold text-texto-apoio"
      >
        {erro ? "Não foi possível ler a Montagem. Tentando de novo…" : "Carregando a Montagem…"}
      </div>
    );
  }

  return (
    <MioloMontagem
      estado={estado}
      somenteLeitura={somenteLeitura}
      agora={agora}
      rejeicao={rejeicao ? textoDaRejeicao(rejeicao) : null}
      aoTocar={(mesa, delta) =>
        enviar({
          tipo: "registro",
          dados: {
            registroId: novoId(),
            tipoRegistro: "mon_placa",
            quantidade: delta,
            natureza: delta > 0 ? "toque" : "ajuste",
            medidaId: mesa.medidaId,
            mesaId: mesa.id,
          },
        })
      }
      aoFecharDia={(confirmouZero) => enviar({ tipo: "jornada.fechar", dados: { dia: estado.dia, confirmouZero } })}
      aoReabrirDia={() => enviar({ tipo: "jornada.reabrir", dados: { dia: estado.dia } })}
    />
  );
}
