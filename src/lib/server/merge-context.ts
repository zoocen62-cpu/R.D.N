import "server-only";
import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import path from "node:path";
import type { CarRoute } from "../car-routes";
import type { MergeAnalysis } from "../route-traffic";

const pending = new Map<string, Promise<MergeAnalysis>>();

async function run(route: CarRoute): Promise<MergeAnalysis> {
  const script = path.join(process.cwd(), "scripts", "road-data", "match.py");
  const python = path.join(process.cwd(), ".venv-step08", "Scripts", "python.exe");
  const database = path.resolve(process.cwd(), "..", "data", "processed", "step09-roads.sqlite");
  const reviews = path.join(path.dirname(database), "step09-verified-signs.json");
  try {
    await Promise.all([access(script), access(python), access(database)]);
  } catch {
    return { status: "unavailable", points: [] };
  }
  return new Promise((resolve) => {
    const fail = () => resolve({ status: "failed", points: [] });
    const processHandle = spawn(python, [script, "--db", database, "merge-context", "-", "--reviews", reviews], {
      windowsHide: true, stdio: ["pipe", "pipe", "ignore"], signal: AbortSignal.timeout(8000),
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
    let output = "";
    processHandle.stdout.setEncoding("utf8").on("data", (value: string) => {
      output += value;
      if (output.length > 100_000) { processHandle.kill(); fail(); }
    });
    processHandle.on("error", fail);
    processHandle.stdin.on("error", fail);
    processHandle.on("close", (code) => {
      if (code !== 0) return fail();
      try {
        const result = JSON.parse(output) as Omit<MergeAnalysis, "status">;
        if (typeof result.release !== "string" || !Array.isArray(result.points)) return fail();
        resolve({ ...result, status: "ok" });
      } catch { fail(); }
    });
    processHandle.stdin.end(JSON.stringify({ id: route.id, segments: route.segments, points: route.points }));
  });
}

export function localMergeContext(route?: CarRoute): Promise<MergeAnalysis> {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL || process.platform !== "win32") {
    return Promise.resolve({ status: "unavailable", points: [] });
  }
  if (!route) return Promise.resolve({ status: "expired", points: [] });
  const existing = pending.get(route.id);
  if (existing) return existing;
  if (pending.size >= 2) return Promise.resolve({ status: "unavailable", points: [] });
  const task = run(route).finally(() => pending.delete(route.id));
  pending.set(route.id, task);
  return task;
}
