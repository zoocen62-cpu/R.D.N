"use client";

import { useEffect, useState } from "react";
import { Button } from "./ui";

type InstallEvent = Event & { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: string }> };

export function PwaControls({ driving }: { driving: boolean }) {
  const [device, setDevice] = useState<"unknown" | "insecure" | "ios" | "android" | "other" | "standalone">("unknown");
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [worker, setWorker] = useState<"checking" | "ready" | "waiting" | "failed" | "unsupported">("checking");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const reportDevice = () => {
      const standalone = displayMode.matches || (navigator as Navigator & { standalone?: boolean }).standalone;
      setDevice(standalone ? "standalone" : !window.isSecureContext ? "insecure"
        : /iPad|iPhone|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
          ? "ios" : /Android/i.test(navigator.userAgent) ? "android" : "other");
    };
    const installable = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent); };
    const installed = () => { setInstall(null); setNotice("홈 화면에 추가됐어요."); };
    window.addEventListener("beforeinstallprompt", installable);
    window.addEventListener("appinstalled", installed);
    displayMode.addEventListener("change", reportDevice);
    const setup = window.setTimeout(() => {
      reportDevice();
      if (!window.isSecureContext || !("serviceWorker" in navigator)) { setWorker("unsupported"); return; }
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then((value) => {
        if (disposed) return;
        setRegistration(value);
        let installing: ServiceWorker | null = null;
        const reportWorker = () => {
          if (!disposed) setWorker(value.waiting ? "waiting" : value.active ? "ready" : installing?.state === "redundant" ? "failed" : "checking");
        };
        const updateFound = () => {
          installing?.removeEventListener("statechange", reportWorker);
          installing = value.installing;
          installing?.addEventListener("statechange", reportWorker);
          reportWorker();
        };
        value.addEventListener("updatefound", updateFound);
        navigator.serviceWorker.addEventListener("controllerchange", reportWorker);
        updateFound();
        cleanup = () => {
          installing?.removeEventListener("statechange", reportWorker);
          value.removeEventListener("updatefound", updateFound);
          navigator.serviceWorker.removeEventListener("controllerchange", reportWorker);
        };
      }).catch(() => { if (!disposed) setWorker("failed"); });
    }, 0);
    return () => {
      disposed = true;
      window.clearTimeout(setup);
      cleanup();
      window.removeEventListener("beforeinstallprompt", installable);
      window.removeEventListener("appinstalled", installed);
      displayMode.removeEventListener("change", reportDevice);
    };
  }, []);

  async function promptInstall() {
    if (!install) return;
    setInstall(null);
    try {
      await install.prompt();
      const { outcome } = await install.userChoice;
      if (outcome === "accepted") setNotice("설치 요청을 확인했어요.");
    } catch { setNotice("설치 창을 열 수 없어요. 브라우저 메뉴에서 설치 여부를 확인하세요."); }
  }

  async function checkUpdate() {
    if (!registration) return;
    try {
      await registration.update();
      setNotice("업데이트 확인을 마쳤어요.");
    } catch { setNotice("업데이트를 확인할 수 없어요. 연결 후 다시 시도하세요."); }
  }

  return <details className="pwa-controls">
    <summary>앱 설치와 업데이트{worker === "waiting" && " · 업데이트 대기"}</summary>
    {device === "standalone" && <p>홈 화면에서 열린 앱이에요.</p>}
    {device === "insecure" && <p>설치와 오프라인 화면 기능에는 HTTPS 연결이 필요해요.</p>}
    {install && device !== "standalone" && <Button onClick={() => void promptInstall()}>R.D.N 설치</Button>}
    {!install && device === "ios" && <p>Safari에서 공유 → 홈 화면에 추가를 선택하세요. 옵션이 보이면 웹 앱으로 열기를 켜세요.</p>}
    {!install && device === "android" && <p>Chrome 메뉴에서 앱 설치 또는 홈 화면에 추가가 보이면 선택하세요.</p>}
    {!install && device === "other" && <p>지원 브라우저의 주소창 또는 메뉴에서 앱 설치를 확인하세요.</p>}
    {worker === "failed" && <p role="status">오프라인 화면을 준비하지 못했어요.</p>}
    {worker === "ready" && <p>기본 오프라인 연결 안내를 준비했어요.</p>}
    {worker === "waiting" && <p role="status">새 버전이 준비됐어요. {driving ? "주행을 마친 다음 " : ""}열려 있는 앱 창을 모두 닫고 다시 열면 적용돼요.</p>}
    {registration && !driving && <Button onClick={() => void checkUpdate()}>업데이트 확인</Button>}
    {notice && <p role="status">{notice}</p>}
  </details>;
}
