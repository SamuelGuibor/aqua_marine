import { configDefaults, defineConfig } from "vitest/config";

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
    // Sem excluir .worktrees, o `npm test` da pasta principal rodaria os testes de todos os cards.
    exclude: [...configDefaults.exclude, ".next/**", ".worktrees/**"],
  },
});
