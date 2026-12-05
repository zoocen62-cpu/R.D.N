import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const flags = process.argv.slice(2);
const diagnostics = flags.includes("--diagnostics");
const production = flags.includes("--production");
const args = flags.filter((flag) => flag !== "--diagnostics" && flag !== "--production");
const extra = diagnostics && args.length === 1 && /^\d{1,5}$/.test(args[0]) ? ["--port", args[0]] : args;

if (!existsSync(".env.local") && existsSync(".env.local.txt")) {
  if (typeof process.loadEnvFile !== "function") {
    console.error("Node.js 20.12 or newer is required to load the legacy environment filename.");
    process.exit(1);
  }
  process.loadEnvFile(".env.local.txt");
}

const result = spawnSync(process.execPath, [
  fileURLToPath(import.meta.resolve("next/dist/bin/next")),
  production ? "start" : "dev", ...extra,
  ...(!extra.some((flag) => /^(-H|--hostname)(=|$)/.test(flag)) ? ["--hostname", "localhost"] : []),
  ...(diagnostics && !extra.some((flag) => /^(-p|--port)(=|$)/.test(flag)) ? ["--port", "3014"] : []),
], {
  stdio: "inherit",
  env: {
    ...process.env,
    ...(diagnostics ? { RDN_ENABLE_API_DIAGNOSTICS: "1" } : {}),
  },
});
process.exitCode = result.status ?? 1;
