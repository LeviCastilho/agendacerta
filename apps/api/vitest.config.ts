import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "api",
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    // Os arquivos dividem o mesmo banco de testes, então rodam em fila e no mesmo processo.
    fileParallelism: false,
    isolate: false,
    // Grupo próprio: o Vitest não mistura projetos com filas de tamanhos diferentes.
    sequence: { groupOrder: 1 },
    testTimeout: 15_000,
  },
});
