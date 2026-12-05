import "server-only";
import { stat } from "node:fs/promises";
import path from "node:path";
import { serviceArea } from "../service";

export const accidentProducts = ["freezing", "lawViolation", "schoolZone", "localGovernment", "pedestrian"] as const;
export type AccidentProduct = (typeof accidentProducts)[number];

const accidentKeys: Record<AccidentProduct, readonly string[]> = {
  freezing: ["TAAS_FREEZING_API_KEY", "TAAS_API_KEY_FREEZING"],
  lawViolation: ["TAAS_LAW_VIOLATION_API_KEY", "TAAS_API_KEY_LAW_VIOLATION"],
  schoolZone: ["TAAS_SCHOOL_ZONE_API_KEY", "TAAS_API_KEY_SCHOOL_ZONE"],
  localGovernment: ["TAAS_LOCAL_GOV_API_KEY", "TAAS_API_KEY_LOCAL_GOV"],
  pedestrian: ["TAAS_PEDESTRIAN_API_KEY", "TAAS_API_KEY_PEDESTRIAN"],
};

type Issue = "missing_key" | "invalid_key" | "invalid_issuer" | "issuer_mismatch";
type Credential = { key: string } | { issue: Issue };

function readCredential(name: string): Credential {
  const key = process.env[name]?.trim();
  if (!key) return { issue: "missing_key" };
  if (key.length > 512 || !/^[!-~]+$/.test(key)) return { issue: "invalid_key" };
  return { key };
}

export function tmapCredential() {
  return readCredential("TMAP_API_KEY");
}

export function accidentCredential(product: AccidentProduct): { issue: Issue } | { key: string; issuer: "data.go.kr" | "koroad" } {
  const dedicated = accidentKeys[product].find((name) => process.env[name]?.trim());
  const credential = readCredential(dedicated ?? "TAAS_API_KEY");
  if ("issue" in credential) return credential;
  const issuer = dedicated && product === "pedestrian" ? "koroad" : process.env.TAAS_KEY_ISSUER?.trim() || "koroad";
  if (issuer !== "data.go.kr" && issuer !== "koroad") return { issue: "invalid_issuer" };
  if (product === "pedestrian" && issuer !== "koroad") return { issue: "issuer_mismatch" };
  return { ...credential, issuer };
}

export function weatherCredential(): { issue: Issue } | { key: string; issuer: "data.go.kr" | "kma-apihub" } {
  const credential = readCredential("KMA_API_KEY");
  if ("issue" in credential) return credential;
  const issuer = process.env.KMA_KEY_ISSUER?.trim() || "data.go.kr";
  if (issuer !== "data.go.kr" && issuer !== "kma-apihub") return { issue: "invalid_issuer" };
  return { ...credential, issuer };
}

export function regionStatus() {
  const region = process.env.SERVICE_REGION?.trim();
  if (!region) return "default_nationwide";
  return [serviceArea.countryCode, serviceArea.label, serviceArea.coverage].includes(region)
    ? "nationwide"
    : "invalid_region";
}

async function directoryStatus(name: string) {
  const directory = process.env[name]?.trim();
  if (!directory) return "missing";
  try {
    return (await stat(path.resolve(directory))).isDirectory() ? "ready" : "not_directory";
  } catch {
    return "unavailable";
  }
}

export async function directoryStatuses() {
  return {
    raw: await directoryStatus("NODELINK_RAW_DIR"),
    processed: await directoryStatus("NODELINK_PROCESSED_DIR"),
    docs: await directoryStatus("NODELINK_DOCS_DIR"),
  };
}

export function queryCredential(key: string) {
  // Existing files may contain the portal's pre-encoded copy of the key.
  try {
    return decodeURIComponent(key);
  } catch {
    return key;
  }
}
