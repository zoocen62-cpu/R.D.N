import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { CarRoute } from "../car-routes";
import { tmapCredential } from "./env";

const receiptLifetimeMs = 15 * 60_000;
export const maxSpatialRequestBytes = 3 * 1024 * 1024;
const receiptPattern = /^v1\.(\d{13})\.([0-9a-f]{64})$/;

function routeMac(json: string, expires: number) {
  const credential = tmapCredential();
  if ("issue" in credential) return;
  const key = createHmac("sha256", credential.key).update("rdn/route-conditions/v1").digest();
  return createHmac("sha256", key).update(`${expires}:`).update(json).digest();
}

export function issueSpatialReceipt(route: CarRoute, now = Date.now()) {
  const fetchedAt = Date.parse(route.source.trafficSnapshot?.retrievedAt ?? "");
  if (!Number.isFinite(fetchedAt) || fetchedAt > now) return;
  const expires = fetchedAt + receiptLifetimeMs;
  if (expires <= now) return;
  const json = JSON.stringify(route);
  // Allow space for the surrounding request, including the receipt and forecast points.
  if (Buffer.byteLength(json) > maxSpatialRequestBytes - 4096) return;
  const mac = routeMac(json, expires);
  if (mac) return `v1.${expires}.${mac.toString("hex")}`;
}

export function verifySpatialReceipt(id: string, route: Record<string, unknown>, receipt: string, now = Date.now()) {
  const parts = receiptPattern.exec(receipt);
  if (!parts || route.id !== id) return { status: "invalid" as const };
  const expires = Number(parts[1]);
  const expected = routeMac(JSON.stringify(route), expires);
  if (!expected || !timingSafeEqual(expected, Buffer.from(parts[2], "hex"))) return { status: "invalid" as const };
  if (now >= expires) return { status: "expired" as const };
  // The MAC authenticates the exact normalized route signed by the route handler.
  return { status: "verified" as const, route: route as CarRoute };
}
