// Tags de cache das leituras de produção (síntese de dados §3.4). Sem `next/*`: a escrita devolve as tags
// e a rota chama `revalidateTag`. "Hoje" não é cacheado; só dia anterior (ou dia que mudou de situação).

/** `dia:<setor>:<AAAA-MM-DD>`. */
export const tagDoDia = (setor: string, dia: string) => `dia:${setor}:${dia}`;

/** `mes:<setor>:<AAAA-MM>`. */
export const tagDoMes = (setor: string, dia: string) => `mes:${setor}:${dia.slice(0, 7)}`;

/** As duas tags que um dia do setor invalida. */
export const tagsDoDia = (setor: string, dia: string) => [tagDoDia(setor, dia), tagDoMes(setor, dia)];

/** Estoque e Ordens de Produção (síntese §3.4): todo pacote do Teste mexe nos dois. */
export const TAG_ESTOQUE = "estoque";
export const TAG_OP = "op";
export const TAGS_ESTOQUE: readonly string[] = [TAG_ESTOQUE, TAG_OP];

/** `pausas:<AAAA-MM-DD>`: a pausa de um dia anterior mudou (RH · Pausas, SCRUM-77). */
export const tagPausas = (dia: string) => `pausas:${dia}`;

/** Catálogo de categorias e motivos de pausa (SCRUM-79 invalida quando o RH edita). */
export const TAG_CONFIG_PAUSAS = "config:pausas";

/**
 * Como invalidar cada tag (`revalidateTag(tag, perfilDaInvalidacao(tag))`). Dia e mês de produção: `{ expire: 0 }`,
 * a próxima leitura já busca de novo (histórico, SCRUM-62 CA8: o registro atrasado aparece na hora). O resto: `max`
 * (serve o dado anterior enquanto busca o novo).
 */
export const perfilDaInvalidacao = (tag: string): "max" | { expire: number } =>
  tag.startsWith("dia:") || tag.startsWith("mes:") ? { expire: 0 } : "max";

/** Cadastro das medidas (mínimo de estoque, SCRUM-74). */
export const TAG_CONFIG_MEDIDAS = "config:medidas";

/** `op:<id>`: uma OP (SCRUM-75/76). */
export const tagDaOP = (id: string) => `op:${id}`;

/** Cadastro que muda a mesa: o botão ligado a ela (Admin › Botões ESP32, SCRUM-89). */
export const TAG_CONFIG_MESAS = "config:mesas";
