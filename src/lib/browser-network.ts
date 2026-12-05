"use client";

import { useSyncExternalStore } from "react";

type Network = "online" | "unstable" | "offline" | "api_error" | "recovered";
const eventName = "rdn-network-state";
let health: Network = "online";
let interruptedAt = 0;

function setHealth(next: Network) {
  if (health === next) return;
  if (next === "offline" || next === "unstable" || next === "recovered") interruptedAt = Date.now();
  health = next;
  window.dispatchEvent(new Event(eventName));
}

export function needsNetworkRefresh(receivedAt?: string) {
  return Boolean(receivedAt && Date.parse(receivedAt) < interruptedAt);
}

function subscribe(listener: () => void) {
  const offline = () => setHealth("offline");
  const online = () => setHealth("recovered");
  window.addEventListener("online", online);
  window.addEventListener("offline", offline);
  window.addEventListener(eventName, listener);
  return () => {
    window.removeEventListener("online", online);
    window.removeEventListener("offline", offline);
    window.removeEventListener(eventName, listener);
  };
}

export function useNetworkHealth() {
  return useSyncExternalStore(subscribe, () => navigator.onLine ? health : "offline", () => "online" as Network);
}

export async function appFetch(path: string, options?: RequestInit) {
  try {
    const response = await fetch(path, options);
    if (!options?.signal?.aborted) setHealth(navigator.onLine ? (response.ok ? "online" : "api_error") : "offline");
    return response;
  } catch (error) {
    if (!options?.signal?.aborted) setHealth(navigator.onLine ? "unstable" : "offline");
    throw error;
  }
}

export const networkMessage = {
  online: "",
  unstable: "연결이 불안정해요. 새 데이터를 받지 못해 경로와 교통정보를 갱신해야 해요.",
  offline: "인터넷 연결이 끊겼어요. 지도·검색·재탐색을 조회할 수 없고 실시간 안내를 일시 중지해요.",
  api_error: "서버에서 요청을 처리하지 못했어요. 실패한 정보는 미확인 상태예요.",
  recovered: "연결이 돌아왔어요. 교통정보 갱신이 필요하며, 새 GPS 측정으로 주행 상태를 확인해요.",
};
