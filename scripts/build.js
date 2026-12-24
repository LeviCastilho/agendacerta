// O mesmo que `npm run build --workspaces`. Existe porque o painel da Hostinger só
// lista comandos simples, e um que repassa para os workspaces não aparece para escolher.
import { execSync } from "node:child_process";

execSync("npm run build --workspaces --if-present", { stdio: "inherit" });
