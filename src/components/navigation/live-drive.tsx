"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeDrivingEvents, initialActionMargin } from "@/lib/action-margin";
import { formatDistance, formatDuration, type CarRoute } from "@/lib/car-routes";
import { advanceDrive, claimDriveCue, nextDriveCue, remainingDrive, type DriveProgress, type GpsFix } from "@/lib/live-navigation";
import { readCoordinates } from "@/lib/places";
import { locationAccuracy, locationErrorStatus, locationOptions } from "@/lib/browser-location";
import { assessDeparture, departureThresholds, type DepartureEvidence } from "@/lib/route-departure";
import { rerouteAllowance, reroutePolicy, type RerouteMode, type RerouteResult } from "@/lib/reroute-policy";
import { coordinateGapMeters } from "@/lib/route-position";
import type { MergeAnalysis, VerifiedRoadNotice } from "@/lib/route-traffic";
import { useTrafficState } from "./route-conditions-panel";
import { Button, Icon, Metric } from "./ui";

export type VehicleView = { fix: GpsFix; meters: number | null };
type Status = "idle" | "waiting" | "tracking" | "arrived" | "denied" | "unavailable" | "timeout" | "stale" | "weak" | "jump" | "unmatched" | "hidden" | "offline";
const statusText: Record<Status, string> = {
  idle: "주행 시작을 누르면 위치 권한을 요청해요.",
  waiting: "새 GPS 위치를 기다리고 있어요.",
  tracking: "GPS 위치와 선택한 경로가 연결됐어요.",
  arrived: "목적지에 도착했어요.",
  denied: "위치 권한이 필요해요. 브라우저 설정에서 허용한 뒤 다시 시작하세요.",
  unavailable: "GPS를 받을 수 없어요. 보안 연결과 기기의 위치 설정을 확인하세요.",
  timeout: "GPS 위치 요청 시간이 초과됐어요. 새 위치를 기다리고 있어요.",
  stale: "새 위치가 들어오지 않아요. 터널이나 신호 수신이 어려운 곳에서는 안내가 일시 중지돼요.",
  weak: "GPS 정확도가 낮아 경로 진행과 음성 안내를 일시 중지했어요.",
  jump: "GPS 위치가 갑자기 바뀌어 다음 측정을 기다리고 있어요.",
  unmatched: "GPS 위치는 수신했지만 선택한 경로에서 진행 위치를 확인하지 못했어요.",
  hidden: "앱이 화면에 표시되면 새로운 GPS 위치를 받아 안내를 재개해요.",
  offline: "네트워크 연결이 끊겨 위치 표시와 안내를 일시 중지했어요.",
};
const stageText = { ahead: "다음 안내", prepare: "사전 준비", approach: "접근 안내", imminent: "회전·진입 지점 임박" };

type RerouteStatus = "idle" | "checking" | "loading" | "cooldown" | "failed" | "limited" | "updated";
const rerouteText: Record<RerouteStatus, string> = {
  idle: "",
  checking: "경로 이탈 가능성을 확인 중이에요.",
  loading: "현재 위치에서 새 경로를 찾고 있어요.",
  cooldown: "다음 재탐색까지 잠시 기다리고 있어요.",
  failed: "새 경로를 찾지 못했어요. 새 GPS 측정을 바탕으로 다시 확인해요.",
  limited: "자동 재탐색 한도에 도달했어요. 새 위치가 확인되면 정차한 상태에서 직접 재탐색할 수 있어요.",
  updated: "새 경로를 적용했어요.",
};

export function LiveDrive({ route, merges, notices, onVehicle, onExit, onEnd, onReroute, isReroute }: {
  route: CarRoute; merges?: MergeAnalysis; notices?: readonly VerifiedRoadNotice[];
  onVehicle: (value: VehicleView | null) => void; onExit: () => void; onEnd: () => void;
  onReroute: (fix: GpsFix, signal: AbortSignal) => Promise<RerouteResult>;
  isReroute: boolean;
}) {
  const [running, setRunning] = useState(false);
  const [matchedSinceStart, setMatchedSinceStart] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [rerouteStatus, setRerouteStatus] = useState<RerouteStatus>("idle");
  const [referenceRoute, setReferenceRoute] = useState<CarRoute | null>(null);
  const invalidatedRoute = useRef<CarRoute | null>(null);
  const referenceOnly = referenceRoute === route;
  const [manualReady, setManualReady] = useState(false);
  const manualAction = useRef<(() => void) | null>(null);
  const [tracked, setProgress] = useState<{ route: CarRoute; progress: DriveProgress } | null>(null);
  const progress = tracked?.route === route ? tracked.progress : null;
  const displayedReroute = rerouteStatus === "idle" && isReroute && running && !referenceOnly && !progress ? "updated" : rerouteStatus;
  const endDialog = useRef<HTMLDialogElement>(null);
  const [gpsSample, setGpsSample] = useState<{ timestamp: number; accuracy: number | null; intervalMs: number | null } | null>(null);
  const [capabilities, setCapabilities] = useState({ speech: false, wake: false, korean: "checking" });
  const [voice, setVoice] = useState(false);
  const [voiceError, setVoiceError] = useState(false);
  const [voiceTest, setVoiceTest] = useState<"waiting" | "started" | "failed" | null>(null);
  const voiceTestActive = useRef(false);
  const [volume, setVolume] = useState(.8);
  const [keepAwake, setKeepAwake] = useState(true);
  const [awake, setAwake] = useState(false);
  const [wakeLimited, setWakeLimited] = useState(false);
  const history = useRef(new Map<string, number>());
  const lastSpoken = useRef(-Infinity);
  const arrivalSpoken = useRef(false);
  const requests = useRef({ lastAt: -Infinity, auto: 0, manual: 0 });
  const [counts, setCounts] = useState({ upstream: 0, unknown: 0, failures: 0, auto: 0, manual: 0 });
  const recentTraffic = useTrafficState(route) === "recent";
  const events = useMemo(() => analyzeDrivingEvents(route, {
    ...initialActionMargin, requireVerifiedMerge: true, trafficEnabled: recentTraffic,
  }, merges), [route, merges, recentTraffic]);

  useEffect(() => {
    const engine = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window ? window.speechSynthesis : null;
    const check = () => {
      const voices = engine?.getVoices() ?? [];
      setCapabilities({ speech: Boolean(engine), wake: "wakeLock" in navigator,
        korean: voices.some(isKorean) ? "available" : voices.length ? "missing" : "checking" });
    };
    const timer = setTimeout(check, 0);
    engine?.addEventListener("voiceschanged", check);
    return () => {
      clearTimeout(timer);
      engine?.removeEventListener("voiceschanged", check);
      engine?.cancel();
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    let watch: number | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let previous: DriveProgress | null = null;
    let previousGps: GpsFix | undefined;
    let epoch = 0;
    let departure: DepartureEvidence | null = null;
    let rerouteJob: AbortController | null = null;
    let rejoin: { startedAt: number; lastAt: number; count: number } | null = null;
    let manualAnchor: GpsFix | null = null;
    let manualFix: GpsFix | null = null;
    history.current.clear();
    lastSpoken.current = -Infinity;
    function cancelReroute() {
      rerouteJob?.abort();
      rerouteJob = null;
      departure = null;
      manualAnchor = null;
      manualFix = null;
      setManualReady(false);
    }
    function requestReroute(fix: GpsFix, mode: RerouteMode) {
      if (rerouteJob || document.hidden || !navigator.onLine
        || Date.now() - fix.timestamp > initialActionMargin.gpsMaxAgeMs) return;
      const now = Date.now();
      const allowance = rerouteAllowance(mode, requests.current, now);
      if (allowance === "limited") { setRerouteStatus("limited"); return; }
      if (allowance === "cooldown") {
        setRerouteStatus((state) => state === "failed" ? state : "cooldown");
        return;
      }
      requests.current[mode]++;
      requests.current.lastAt = now;
      setCounts((value) => ({ ...value, [mode]: value[mode] + 1 }));
      setManualReady(false);
      const job = new AbortController();
      rerouteJob = job;
      setRerouteStatus("loading");
      const timeout = AbortSignal.timeout(reroutePolicy.timeoutMs);
      function finish(result: RerouteResult) {
        setCounts((value) => ({ ...value, upstream: value.upstream + (result.upstreamRequests ?? 0),
          unknown: value.unknown + Number(result.upstreamRequests === null),
          failures: value.failures + Number(!job.signal.aborted && !result.accepted) }));
        if (job.signal.aborted) return;
        rerouteJob = null;
        departure = null;
        setRerouteStatus(result.accepted ? "updated" : "failed");
      }
      void onReroute(fix, AbortSignal.any([job.signal, timeout])).then(finish)
        .catch(() => finish({ accepted: false, upstreamRequests: null }));
    }
    manualAction.current = () => {
      if (manualFix) requestReroute(manualFix, "manual");
    };
    function stopWatch() {
      epoch++;
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      watch = undefined;
      clearTimeout(expiry);
      cancelReroute();
      rejoin = null;
    }
    function pause(reason: Status) {
      setStatus(reason);
      setProgress(null);
      onVehicle(null);
      if ((!voiceTestActive.current || reason === "hidden" || reason === "offline") && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    }
    function restart() {
      stopWatch();
      previous = null;
      previousGps = undefined;
      if (document.hidden || !navigator.onLine) {
        pause(document.hidden ? "hidden" : "offline");
        setRerouteStatus("idle");
        return;
      }
      pause("waiting");
      const currentEpoch = epoch;
      const foregroundAt = Date.now();
      let lastTimestamp: number | null = null;
      watch = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
        if (epoch !== currentEpoch) return;
        if (!Number.isFinite(timestamp) || timestamp < foregroundAt || (lastTimestamp !== null && timestamp <= lastTimestamp)) return;
        setGpsSample({ timestamp, accuracy: locationAccuracy(coords.accuracy),
          intervalMs: lastTimestamp === null ? null : timestamp - lastTimestamp });
        lastTimestamp = timestamp;
        clearTimeout(expiry);
        const point = readCoordinates(coords.latitude, coords.longitude);
        if (!point) {
          cancelReroute();
          setRerouteStatus((state) => state === "loading" || state === "checking" ? "idle" : state);
          return pause("unavailable");
        }
        const result = advanceDrive(route, { ...point, timestamp, accuracy: coords.accuracy, heading: coords.heading,
          speed: coords.speed }, previous, Date.now(), previousGps);
        setStatus(result.status);
        if (result.status === "tracking" || result.status === "arrived") {
          previous = result.progress;
          previousGps = previous.fix;
          if (invalidatedRoute.current === route) {
            if (!rejoin || timestamp - rejoin.lastAt > 6_000) rejoin = { startedAt: timestamp, lastAt: timestamp, count: 1 };
            else if (timestamp - rejoin.lastAt >= 1000) rejoin = { ...rejoin, lastAt: timestamp, count: rejoin.count + 1 };
            if (rejoin.count >= reroutePolicy.rejoinSamples && timestamp - rejoin.startedAt >= reroutePolicy.rejoinDurationMs) {
              invalidatedRoute.current = null;
              setReferenceRoute(null);
            }
          }
          if (invalidatedRoute.current === route) {
            departure = null;
            manualAnchor = null;
            manualFix = null;
            setManualReady(false);
            setStatus("unmatched");
            onVehicle({ fix: previous.fix, meters: null });
          } else {
            cancelReroute();
            setRerouteStatus((state) => state === "updated" ? state : "idle");
            setMatchedSinceStart(true);
            setProgress({ route, progress: previous });
            onVehicle({ fix: previous.fix, meters: previous.match.distanceMeters });
            if (result.status === "arrived") {
              stopWatch();
              setRunning(false);
              return;
            }
          }
        } else {
          rejoin = null;
          if (previous) previous = { ...previous, arrivalFixes: 0 };
          pause(result.status);
          if (result.status === "unmatched") {
            previousGps = result.fix;
            onVehicle({ fix: result.fix, meters: null });
            departure = assessDeparture(route, result.fix, departure, previous?.match);
            if (departure.state === "confirmed") {
              invalidatedRoute.current = route;
              setReferenceRoute(route);
              manualAnchor = result.fix;
              manualFix = null;
              setManualReady(false);
              requestReroute(result.fix, "auto");
            }
            else {
              const fix = result.fix;
              manualFix = manualAnchor && fix.speed !== null && fix.speed <= reroutePolicy.manualStationarySpeedMps
                && fix.accuracy <= departureThresholds.accuracyMeters
                && coordinateGapMeters(manualAnchor, fix) <= reroutePolicy.manualAnchorRadiusMeters ? fix : null;
              if (!manualFix) manualAnchor = null;
              setManualReady(Boolean(manualFix && !rerouteJob && requests.current.auto >= reroutePolicy.maxAutomatic
                && rerouteAllowance("manual", requests.current, Date.now()) === "allowed"));
              if (rerouteJob && !manualFix && departure.state === "uncertain") cancelReroute();
              if (!rerouteJob) setRerouteStatus((state) =>
                state === "failed" || state === "limited" ? state : departure?.state === "checking" ? "checking" : "idle");
            }
          } else {
            cancelReroute();
            setRerouteStatus((state) => state === "loading" || state === "checking" ? "idle" : state);
          }
        }
        expiry = setTimeout(() => {
          cancelReroute();
          setRerouteStatus((state) => state === "loading" || state === "checking" ? "idle" : state);
          pause("stale");
        }, Math.max(0, initialActionMargin.gpsMaxAgeMs - (Date.now() - timestamp)));
      }, (error) => {
        if (epoch !== currentEpoch) return;
        clearTimeout(expiry);
        previous = null;
        previousGps = undefined;
        cancelReroute();
        setRerouteStatus((state) => state === "loading" || state === "checking" ? "idle" : state);
        const reason = locationErrorStatus(error.code);
        pause(reason);
        if (reason === "denied") setRunning(false);
      }, locationOptions);
    }
    function hide() { stopWatch(); previous = null; previousGps = undefined; pause("hidden"); }
    function restore(event: PageTransitionEvent) { if (event.persisted || watch === undefined) restart(); }
    restart();
    document.addEventListener("visibilitychange", restart);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    window.addEventListener("online", restart);
    window.addEventListener("offline", restart);
    return () => {
      stopWatch();
      document.removeEventListener("visibilitychange", restart);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("online", restart);
      window.removeEventListener("offline", restart);
      onVehicle(null);
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, [route, running, onVehicle, onReroute]);

  useEffect(() => {
    if (!running || !keepAwake || !capabilities.wake) return;
    let lock: WakeLockSentinel | undefined;
    let disposed = false;
    let pending = false;
    let generation = 0;
    function release() {
      generation++;
      const acquired = lock;
      lock = undefined;
      if (acquired) void acquired.release().catch(() => undefined);
      if (!disposed) setAwake(false);
    }
    async function acquire() {
      if (document.hidden || pending || (lock && !lock.released)) return;
      const requestGeneration = generation;
      pending = true;
      try {
        const acquired = await navigator.wakeLock.request("screen");
        if (disposed || document.hidden || requestGeneration !== generation) { await acquired.release(); return; }
        lock = acquired;
        setWakeLimited(false);
        setAwake(true);
        acquired.addEventListener("release", () => {
          if (!disposed && lock === acquired) {
            setAwake(false);
            setWakeLimited(!document.hidden);
          }
        }, { once: true });
      } catch {
        if (!disposed && !document.hidden) { setAwake(false); setWakeLimited(true); }
      }
      finally {
        pending = false;
        if (!disposed && !document.hidden && requestGeneration !== generation) void acquire();
      }
    }
    const visibility = () => { if (document.hidden) release(); else void acquire(); };
    const show = () => { void acquire(); };
    void acquire();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", release);
    window.addEventListener("pageshow", show);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", release);
      window.removeEventListener("pageshow", show);
      release();
    };
  }, [running, keepAwake, capabilities.wake]);

  const cue = !referenceOnly && progress && status === "tracking"
    ? nextDriveCue(route, progress, progress.fix.timestamp, merges, notices, events, recentTraffic) : null;
  const remaining = !referenceOnly && progress ? remainingDrive(route, progress.match.distanceMeters) : null;
  const eta = progress && remaining?.seconds != null
    ? new Date(progress.fix.timestamp + remaining.seconds * 1000).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) : null;
  const showingDeparture = running && !matchedSinceStart && !referenceOnly && !progress
    && status !== "hidden" && status !== "offline";
  const departureSegment = showingDeparture ? route.segments[0] : undefined;
  const departureSummary = showingDeparture ? route.summaries[0] : undefined;
  const departureAction = departureSegment && route.points.find((point) =>
    point.continuityGroup === departureSegment.continuityGroup
      && point.distanceAlongRouteMeters !== null
      && point.turn.verification === "documented" && point.turn.maneuver !== null);
  const departureDistance = departureAction?.distanceAlongRouteMeters != null && departureSegment
    ? Math.max(0, departureAction.distanceAlongRouteMeters - departureSegment.vertexDistancesMeters[0]) : null;
  const approaching = Boolean(cue && cue.stage !== "ahead");
  const caution = cue && approaching && (cue.emphasis || cue.complexIntersection || cue.congestionEntry || cue.consecutiveGap !== null);
  const displayMode = displayedReroute === "loading" ? "rerouting" : referenceOnly ? "off-route" : status === "arrived" ? "arrived"
    : showingDeparture ? "departure" : status === "tracking" ? approaching ? "maneuver" : "cruising" : status;
  const maneuver = cue?.maneuver ?? departureAction?.turn.maneuver;
  const maneuverSymbol = maneuver === "left" ? "↰" : maneuver === "right" ? "↱"
    : maneuver === "uturn" ? "↶" : maneuver === "branch" ? "⑂" : cue?.emphasis === "traffic" ? "⚠" : null;
  const primaryTitle = displayMode === "rerouting" ? "경로 다시 찾는 중" : displayMode === "off-route" ? "선택 경로를 벗어났어요"
    : displayMode === "departure" ? "출발 경로 안내" : displayMode === "arrived" ? "목적지 도착"
    : displayMode === "cruising" ? "경로를 따라 주행" : displayMode === "maneuver" ? cue?.label
    : status === "offline" ? "네트워크 연결 끊김" : status === "denied" ? "위치 권한 필요"
    : status === "weak" || status === "stale" || status === "jump" || status === "unmatched" || status === "unavailable" || status === "timeout"
      ? "현재 주행 위치 확인 중" : "다음 안내 대기";

  useEffect(() => {
    if (rerouteStatus !== "updated") return;
    const timer = window.setTimeout(() => setRerouteStatus("idle"), 4_000);
    return () => window.clearTimeout(timer);
  }, [rerouteStatus]);

  useEffect(() => {
    if (!voice || !capabilities.speech || !volume || document.hidden || !navigator.onLine || voiceTestActive.current) return;
    if (status === "arrived" && !arrivalSpoken.current) {
      arrivalSpoken.current = true;
      speak("목적지에 도착했습니다.", volume, () => setVoiceError(true));
      return;
    }
    if (!cue || !progress || Date.now() - progress.fix.timestamp > initialActionMargin.gpsMaxAgeMs) return;
    const now = Date.now();
    if (!claimDriveCue(history.current, cue, now, lastSpoken.current)) return;
    lastSpoken.current = now;
    const distance = Math.max(10, Math.round(cue.remaining / 10) * 10);
    speak(`${cue.stage === "imminent" ? "잠시 후" : `약 ${distance} 미터 앞`} ${cue.label}. ${cue.stage === "prepare" || lastSpoken.current === now && cue.emphasis === "unprotected_left" ? cue.guidance : ""}`, volume,
      () => setVoiceError(true));
  }, [voice, capabilities.speech, volume, status, cue, progress]);

  function toggleDrive() {
    if (running) { endDialog.current?.showModal(); return; }
    if (!window.isSecureContext || !navigator.geolocation) { setStatus("unavailable"); return; }
    history.current.clear();
    lastSpoken.current = -Infinity;
    arrivalSpoken.current = false;
    setGpsSample(null);
    setMatchedSinceStart(false);
    setRerouteStatus("idle");
    setProgress(null);
    setStatus("waiting");
    setRunning(true);
    window.scrollTo(0, 0);
    if (voice && volume) playVoiceTest();
    else if (voiceTestActive.current) {
      voiceTestActive.current = false;
      window.speechSynthesis.cancel();
    }
  }

  function toggleVoice() {
    setVoiceError(false);
    setVoice(!voice);
    if (voice) window.speechSynthesis.cancel();
    else if (volume) playVoiceTest();
  }

  function playVoiceTest() {
    setVoiceError(false);
    setVoiceTest("waiting");
    voiceTestActive.current = true;
    speak("R.D.N 음성 안내를 시작합니다", volume, () => {
      voiceTestActive.current = false;
      setVoiceTest("failed");
    }, () => setVoiceTest("started"), () => { voiceTestActive.current = false; });
  }

  return <section className="surface drive-panel" role="region" aria-label="실시간 GPS 주행" data-drive-mode={displayMode}
    data-drive-active={running || undefined} data-reroute={displayedReroute} data-gps={status}>
    <div className="drive-guidance">
    <div className="drive-heading"><h2>실시간 주행</h2>
      {!running && status !== "arrived" && <Button variant="primary" onClick={toggleDrive}>{status === "idle" ? "GPS 주행 시작" : "GPS 주행 다시 시작"}</Button>}
    </div>
    <div className={`turn-card ${caution || referenceOnly ? "drive-caution" : ""}`}>
      <span className="turn-icon" aria-hidden="true">{approaching || showingDeparture ? maneuverSymbol ?? <Icon name="navigation" size={28} /> :
        status === "arrived" ? "✓" : <Icon name="navigation" size={28} />}</span>
      <div className="turn-copy">
        <p className="turn-stage">{cue ? stageText[cue.stage] : showingDeparture ? "출발 경로 안내 · 출발지 기준" : "GPS 주행 상태"}</p>
        {approaching && cue && <p className="turn-distance">{formatDistance(Math.round(cue.remaining))} 앞</p>}
        {departureDistance != null && <p className="turn-distance">약 {formatDistance(Math.round(departureDistance))}</p>}
        <h3>{departureAction?.turn.label ?? primaryTitle}</h3>
        {departureSegment?.name && <p>{departureSegment.name}</p>}
        {cue && !approaching && <p>{formatDistance(Math.round(cue.remaining))} 앞 · {cue.label}</p>}
        {approaching && cue?.roadName && <p>{cue.roadName}</p>}
      </div>
    </div>
    {cue && approaching && (caution || cue.margin) && <aside className="drive-preparation" aria-label="사전 준비 안내">
      {cue.emphasis === "unprotected_left" && <strong>비보호 좌회전 준비</strong>}
      {cue.emphasis === "traffic" && <strong>정체 구간 합류 준비</strong>}
      {cue.emphasis === "merge" && <strong>{cue.maneuver === "entrance" ? "일반 합류 사전 안내" : "도로 분기·진출 안내"}</strong>}
      {cue.congestionEntry && <strong>지체·정체 구간 진입 안내</strong>}
      {cue.consecutiveGap !== null && <p><strong>연속 회전</strong> · 경로상 다음 회전까지 간격 약 {formatDistance(Math.round(cue.consecutiveGap))}</p>}
      {cue.complexIntersection && <p><strong>복잡한 교차로 가능성</strong> · 진입 전 도로 표지판을 확인하세요.</p>}
      {cue.margin && <p><strong>Action Margin</strong> · {cue.margin.distanceMarginMeters <= 0 ? "지금 준비가 필요한 구간" : "사전 준비 구간"}</p>}
      {cue.guidance && <p>{cue.guidance}</p>}
    </aside>}
    {showingDeparture && <p role="status" className="drive-gps-status">{status === "waiting" || status === "unmatched"
      ? "GPS 경로 위치 확인 중 · 실시간 거리 안내 대기" : statusText[status]}</p>}
    {!showingDeparture && status !== "tracking" && !referenceOnly && <p role="status" className="drive-gps-status">{statusText[status]}</p>}
    {referenceOnly && <p className="drive-reroute">이전 경로 · 참고용. 회전·합류 안내를 중지했어요.</p>}
    {displayedReroute !== "idle" && !(showingDeparture && displayedReroute === "checking") &&
      <p role="status" className="drive-reroute">{rerouteText[displayedReroute]}</p>}
    </div>
    <div className="drive-trip">
    <dl className="route-metrics drive-summary">
      <Metric label={departureSummary ? "전체 경로 거리" : "남은 거리"}>
        {departureSummary ? formatDistance(departureSummary.distanceMeters) : remaining ? formatDistance(Math.round(remaining.remainingMeters)) : "확인 중"}
      </Metric>
      <Metric label={departureSummary ? "조회 시 예상 시간" : "남은 시간"}>
        {departureSummary ? formatDuration(departureSummary.timeSeconds) : remaining?.seconds != null ? formatDuration(Math.ceil(remaining.seconds)) : "확인 중"}
      </Metric>
      <Metric label="예상 도착">{eta ?? "확인 중"}</Metric>
    </dl>
    {referenceOnly && running && counts.auto >= reroutePolicy.maxAutomatic && <Button disabled={!manualReady}
      onClick={() => manualAction.current?.()}>현재 위치에서 직접 재탐색</Button>}
    {referenceOnly && counts.manual >= reroutePolicy.maxManual && <p className="muted">이 주행 화면의 수동 재탐색 한도에도 도달했어요.</p>}
    {(counts.auto > 0 || counts.manual > 0) && <details className="route-data">
      <summary>재탐색 호출 현황</summary>
      <p>자동 시도 {counts.auto}회 · 수동 시도 {counts.manual}회 · 실패 {counts.failures}회</p>
      <p>확인된 TMAP 요청 {counts.upstream}건{counts.unknown > 0 ? ` · 공급자 요청 건수를 확인하지 못한 시도 ${counts.unknown}회` : ""}</p>
    </details>}
    <div className="route-preview-controls">
      {!running && status !== "arrived" && <Button onClick={onExit}>경로 안내 미리보기</Button>}
    </div>
    <div className="drive-options">
      <Button disabled={!capabilities.speech} aria-pressed={voice} onClick={toggleVoice}>
        {capabilities.speech ? (voice ? "음성 끄기" : "한국어 음성 켜기") : "음성 합성 미지원"}
      </Button>
      {!running && <Button disabled={!capabilities.speech || !volume} onClick={playVoiceTest}>한국어 음성 테스트</Button>}
      {running && <Button onClick={toggleDrive}>주행 종료</Button>}
      {status === "arrived" && <Button variant="primary" onClick={onEnd}>홈으로</Button>}
    </div>
    {!running && voiceTest && <p role="status" className="muted">{voiceTest === "started" ? "브라우저에서 음성 재생을 시작했어요."
      : voiceTest === "failed" ? "한국어 음성을 재생할 수 없어요. 화면 안내를 사용하세요." : "기기의 음성 응답을 기다리고 있어요."}</p>}
    <details className="route-data">
      <summary>주행 설정 및 GPS 상태</summary>
      <p className="muted">GPS 정확도 기준 {initialActionMargin.gpsAccuracyMeters}m · 최대 측정 나이 {initialActionMargin.gpsMaxAgeMs / 1000}초</p>
      {gpsSample && <p className="muted">최근 측정 오차 {gpsSample.accuracy === null ? "미확인" : `약 ${gpsSample.accuracy}m`}
        {" · "}{new Date(gpsSample.timestamp).toLocaleTimeString("ko-KR")}
        {gpsSample.intervalMs !== null && ` · 이전 측정 후 ${(gpsSample.intervalMs / 1000).toFixed(1)}초`}</p>}
      {remaining && <p className="muted">{remaining.missingTiming ? "누락된 구간 시간이 있어 전체 경로 시간을 남은 거리 비율로 추정했어요."
        : "남은 경로 구간의 TMAP 예상 소요시간을 합산했어요."} 교통 기준은 경로 조회 시점이에요.</p>}
      <div className="drive-options">
      <label>음성 볼륨 <input type="range" min="0" max="1" step=".1" value={volume} disabled={!capabilities.speech}
        onChange={(event) => { const value = Number(event.target.value); setVolume(value); if (!value) window.speechSynthesis.cancel(); }} /> {Math.round(volume * 100)}%</label>
      <label><input type="checkbox" checked={keepAwake} disabled={!capabilities.wake}
        onChange={(event) => { setKeepAwake(event.target.checked); setAwake(false); }} /> 화면 켜짐 유지</label>
      <span className="muted">{!capabilities.wake ? "화면 유지 미지원" : running && keepAwake
        ? (awake ? "화면 유지 중" : wakeLimited ? "브라우저가 화면 유지를 제한했어요." : "화면 유지 대기 중") : ""}</span>
    </div>
      {capabilities.speech && capabilities.korean !== "available" && <p className="muted">
      {capabilities.korean === "missing" ? "기기의 음성 목록에 한국어가 없어요. 화면 안내를 사용할 수 있어요." : "기기의 한국어 음성 지원을 아직 확인하지 못했어요."}
    </p>}
    <p className="muted">화면을 켜고 이 탭을 표시해 주세요. 백그라운드에서는 위치와 음성이 중단될 수 있어요.</p>
    </details>
    {voiceError && <p className="muted" role="status">기기에서 한국어 음성을 재생할 수 없어요. 화면 안내를 확인하세요.</p>}
    </div>
    <dialog ref={endDialog} className="surface drive-end-dialog" aria-labelledby="drive-end-title">
      <h2 id="drive-end-title">주행 안내를 종료할까요?</h2>
      <div className="drive-options">
        <Button variant="primary" onClick={() => endDialog.current?.close()}>주행 계속</Button>
        <Button onClick={() => { endDialog.current?.close(); onEnd(); }}>안내 종료</Button>
      </div>
    </dialog>
  </section>;
}

function isKorean(voice: SpeechSynthesisVoice) {
  return /^ko(?:[-_]|$)/i.test(voice.lang);
}

function speak(text: string, volume: number, onError: () => void, onStart?: () => void, onEnd?: () => void) {
  const engine = window.speechSynthesis;
  const voices = engine.getVoices();
  const korean = voices.filter(isKorean);
  engine.cancel();
  const item = new SpeechSynthesisUtterance(text);
  item.lang = "ko-KR";
  item.volume = volume;
  item.voice = korean.find((voice) => voice.localService) ?? korean[0] ?? null;
  item.onstart = () => onStart?.();
  item.onend = () => onEnd?.();
  item.onerror = (event) => {
    if (event.error === "canceled" || event.error === "interrupted") onEnd?.();
    else onError();
  };
  try { engine.speak(item); } catch { onError(); }
}
