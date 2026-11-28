// Para onde o proxy.ts manda cada pedido de página (SCRUM-34/36). Pura: sem Next e sem Auth.js,
// para o teste. É só a checagem rápida do cookie; a de verdade é `paginaExige*` (lib/auth/acesso.ts).

const PROTEGIDAS = ["/area", "/rh", "/admin", "/configurar-tablet"];

const sobCaminho = (caminho: string, base: string) => caminho === base || caminho.startsWith(`${base}/`);

export type QuemPede = {
  temSessao: boolean;
  /** Papel gravado no JWT; a conferência no banco é das páginas (`paginaExigeAdmin`). */
  papel?: string;
  temTablet: boolean;
};

/**
 * Para onde o proxy manda o pedido de página (GET), ou nulo para seguir. Pura, para o teste.
 * `rh` no Admin já sai daqui para /area: sem isso a casca do Admin chegava a aparecer antes do
 * redirecionamento da página.
 */
export function destinoDoProxy(caminho: string, { temSessao, papel, temTablet }: QuemPede): string | null {
  if (caminho === "/") {
    // Tablet vinculado: a página / confere o token no banco e manda para o setor dele.
    if (temTablet) return null;
    return temSessao ? "/area" : "/entrar";
  }
  if (caminho === "/entrar") return temSessao ? "/area" : null;
  // Fábrica (SCRUM-45): abre com tablet vinculado ou com sessão; a página decide registrar ou só ler.
  if (sobCaminho(caminho, "/fabrica")) return temSessao || temTablet ? null : "/entrar";
  if (!PROTEGIDAS.some((base) => sobCaminho(caminho, base))) return null;
  if (!temSessao) return "/entrar";
  if (sobCaminho(caminho, "/admin") && papel !== "admin") return "/area";
  return null;
}

/** Como uma tela de setor abre (SCRUM-45). */
export type AcessoAoSetor =
  | { modo: "registrar" }
  | { modo: "leitura" }
  | { modo: "redirecionar"; destino: string };

/**
 * Tablet vinculado a um setor registra no dele e, em outro setor, é levado para o dele (mesmo com sessão).
 * Sessão de RH/Admin, ou tablet da TV, abre qualquer setor só para leitura. Sem nenhum dos dois, /entrar.
 */
export function acessoAoSetor(
  setor: string,
  quem: { tablet: { setorId: string | null; modo: "setor" | "tv" } | null; temSessao: boolean },
  rotaDoSetor: (setorId: string) => string,
): AcessoAoSetor {
  const { tablet, temSessao } = quem;
  if (tablet?.modo === "setor" && tablet.setorId) {
    return tablet.setorId === setor ? { modo: "registrar" } : { modo: "redirecionar", destino: rotaDoSetor(tablet.setorId) };
  }
  if (temSessao || tablet) return { modo: "leitura" };
  return { modo: "redirecionar", destino: "/entrar" };
}
