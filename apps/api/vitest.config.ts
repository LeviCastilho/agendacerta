import { defineProject } from "vitest/config";

export default defineProject({
  test: {
    name: "api",
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    // Os arquivos dividem o mesmo banco de testes, então rodam em fila e no mesmo processo.
    fileParallelism: false,
    isolate: false,
    testTimeout: 15_000,
  },
});
