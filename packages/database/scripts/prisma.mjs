import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { config } from "dotenv";

const packageDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const localEnv = path.join(packageDirectory, ".env");
const apiEnv = path.resolve(packageDirectory, "../../apps/api/.env.local");

if (existsSync(apiEnv)) config({ path: apiEnv });
if (existsSync(localEnv)) config({ path: localEnv, override: true });

if (!process.env.DATABASE_URL) {
  const requiredVariables = [
    "DATABASE_HOST",
    "DATABASE_PORT",
    "DATABASE_NAME",
    "DATABASE_USER",
    "DATABASE_PASSWORD",
  ];
  const missingVariables = requiredVariables.filter(
    (variable) => process.env[variable] === undefined,
  );

  if (missingVariables.length > 0) {
    console.error(`Missing database variables: ${missingVariables.join(", ")}`);
    process.exit(1);
  }

  const user = encodeURIComponent(process.env.DATABASE_USER);
  const password = encodeURIComponent(process.env.DATABASE_PASSWORD);
  const database = encodeURIComponent(process.env.DATABASE_NAME);
  process.env.DATABASE_URL = `mysql://${user}:${password}@${process.env.DATABASE_HOST}:${process.env.DATABASE_PORT}/${database}`;
}

const prismaCli = fileURLToPath(import.meta.resolve("prisma/build/index.js"));
const result = spawnSync(process.execPath, [prismaCli, ...process.argv.slice(2)], {
  cwd: packageDirectory,
  env: process.env,
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
