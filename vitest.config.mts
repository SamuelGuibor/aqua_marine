import { configDefaults, defineConfig } from "vitest/config";

// Sem excluir .worktrees, o `npm test` da pasta principal rodaria os testes de todos os cards.
// `services/**` é projeto à parte (Lambda de PDF, SCRUM-83) com testes do próprio Node (`node --test`), no job do CI dele.
const fora = [...configDefaults.exclude, ".next/**", ".worktrees/**", "services/**"];

export default defineConfig({
  // Lê o atalho `@/` direto do tsconfig.json.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    // Máquina em UTC: prova que as contas de dia usam o fuso da fábrica, não o da máquina.
    env: { TZ: "UTC" },
    // Os testes de integração (PGlite com as migrations e o seed) rodam em paralelo e pesam na máquina: a primeira
    // chamada ao Intl de um worker carregado passava dos 5 s padrão e derrubava testes puros de data.
    testTimeout: 20_000,
    exclude: fora,
    projects: [
      { extends: true, test: { name: "unidade", exclude: [...fora, "**/*.integracao.test.ts"] } },
      {
        extends: true,
        test: {
          name: "integracao",
          include: ["**/*.integracao.test.ts"],
          // PGlite aplica as migrations e o seed no `beforeAll` de cada arquivo: com a máquina carregada (vários
          // arquivos em paralelo) isso passava dos 10 s padrão do gancho (auditoria A2). Folga de sobra, sem esconder
          // teste travado.
          hookTimeout: 120_000,
          testTimeout: 60_000,
        },
      },
    ],
  },
});
