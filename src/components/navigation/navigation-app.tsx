"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { routeOptionNames, type RouteComparison } from "@/lib/car-routes";
import { burdenOptions, defaultPreferences, type Preferences } from "@/lib/driver-preferences";
import { readCoordinates, type Place } from "@/lib/places";
import { serviceArea } from "@/lib/service";
import { difficultyLabels } from "@/lib/driving-difficulty";
import { recommendRoutes } from "@/lib/route-recommendation";
import { emptyField, lookup, PlaceField, SearchHistory, tmapRequest, type FieldId, type PlaceFieldValue } from "./place-search";
import { RouteCard, RouteDetail, RoutePreview, routeIssuesMessage } from "./route-details";
import { TmapMap } from "./tmap-map";
import { AccidentHotspotsPanel, type HotspotView } from "./accident-hotspots-panel";
import type { HotspotQuery } from "@/lib/taas/hotspots";
import { weatherPoints, type RouteWeather } from "@/lib/route-weather";
import { routeUseLimitMs, type MergeAnalysis } from "@/lib/route-traffic";
import { RouteConditionsPanel, type ConditionView } from "./route-conditions-panel";
import { Button, Icon } from "./ui";
import { LiveDrive, type VehicleView } from "./live-drive";
import { locationAccuracy, locationErrorStatus, locationOptions } from "@/lib/browser-location";
import type { GpsFix } from "@/lib/live-navigation";
import type { RerouteResult } from "@/lib/reroute-policy";
import { appFetch, networkMessage, useNetworkHealth } from "@/lib/browser-network";
import { PwaControls } from "./pwa-controls";
import { initialActionMargin } from "@/lib/action-margin";

type Screen = "home" | "compare" | "detail" | "settings" | "drive";
const burdenLevels = ["낮음", "보통", "높음"] as const;
const timeOptions = [0, 5, 10, 15, 20];
const storageKey = "rdn-driver-preferences";
const themeKey = "rdn-display-theme";

function readTheme() {
  try {
    const theme = localStorage.getItem(themeKey);
    if (theme === "light" || theme === "dark") return theme;
  } catch { /* Storage can be disabled in the browser. */ }
  return "system";
}

function subscribeToTheme(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    const preferences: Preferences = { ...defaultPreferences };
    for (const { id } of burdenOptions) {
      if (burdenLevels.includes(saved?.[id])) preferences[id] = saved[id];
    }
    if (timeOptions.includes(saved?.extraMinutes)) preferences.extraMinutes = saved.extraMinutes;
    return preferences;
  } catch {
    return { ...defaultPreferences };
  }
}

export function NavigationApp() {
  const storedTheme = useSyncExternalStore(subscribeToTheme, readTheme, () => "system" as const);
  const [selectedTheme, setSelectedTheme] = useState<ReturnType<typeof readTheme>>();
  const theme = selectedTheme ?? storedTheme;
  const [mapExpanded, setMapExpanded] = useState(false);
  const [screen, setScreen] = useState<Screen>("home");
  const [liveDrive, setLiveDrive] = useState(false);
  const network = useNetworkHealth();
  const [vehicle, setVehicle] = useState<VehicleView | null>(null);
  const [rerouteOrigin, setRerouteOrigin] = useState<{ routeId: string; place: Place }>();
  const [followVehicle, setFollowVehicle] = useState(true);
  const stopFollowing = useCallback(() => setFollowVehicle(false), []);
  const [settingsReturn, setSettingsReturn] = useState<Screen>("home");
  const [fields, setFields] = useState<Record<FieldId, PlaceFieldValue>>({ origin: emptyField, destination: emptyField });
  const [activeField, setActiveField] = useState<FieldId>("origin");
  const [mapFocus, setMapFocus] = useState<FieldId>("origin");
  const [locating, setLocating] = useState(false);
  const locationJob = useRef<AbortController | null>(null);
  const [routeId, setRouteId] = useState<string>();
  const [comparison, setComparison] = useState<RouteComparison | null>(null);
  const [comparing, setComparing] = useState(false);
  const routeRequest = useRef<AbortController>(null);
  const hotspotRequest = useRef<AbortController>(null);
  const [hotspots, setHotspots] = useState<HotspotView>();
  const conditionsRequest = useRef<AbortController>(null);
  const [conditions, setConditions] = useState<ConditionView>();
  const [driveRoads, setDriveRoads] = useState<{ routeId: string; analysis: MergeAnalysis }>();
  const [preferences, setPreferences] = useState<Preferences>({ ...defaultPreferences });
  const [savedPreferences, setSavedPreferences] = useState<Preferences>({ ...defaultPreferences });
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const previousScreen = useRef<Screen>("home");
  const recommendation = useMemo(() => recommendRoutes(comparison?.routes ?? [], savedPreferences), [comparison, savedPreferences]);
  const selectedId = routeId ?? recommendation.preferredId;
  const selectedEntry = recommendation.entries.find(({ route }) => route.id === selectedId);
  const route = selectedEntry?.route;
  const spatialReceipt = route ? comparison?.spatialReceipts?.[route.id] : undefined;
  const currentHotspots = route && hotspots?.routeId === route.id ? hotspots : undefined;
  const currentConditions = route && conditions?.routeId === route.id ? conditions : undefined;
  const merges = currentConditions?.status === "ready" && currentConditions.merges.status === "ok" ? currentConditions.merges
    : driveRoads?.routeId === route?.id ? driveRoads?.analysis : undefined;
  const liveRoute = screen === "drive" && liveDrive && !merges ? route : undefined;
  const sharedFactors = recommendation.shared;
  const origin = fields.origin.place;
  const destination = fields.destination.place;
  const routeOrigin = rerouteOrigin && rerouteOrigin.routeId === route?.id ? rerouteOrigin.place : origin;

  useEffect(() => () => {
    locationJob.current?.abort();
    routeRequest.current?.abort();
    hotspotRequest.current?.abort();
    conditionsRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (!liveRoute) return;
    const job = new AbortController();
    appFetch("/api/route-conditions", { method: "POST", signal: job.signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ routeId: liveRoute.id, roadOnly: true, ...(spatialReceipt ? { route: liveRoute, receipt: spatialReceipt } : {}) }) }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json() as { merges: MergeAnalysis };
      if (!job.signal.aborted) setDriveRoads({ routeId: liveRoute.id, analysis: result.merges });
    }).catch(() => undefined);
    return () => job.abort();
  }, [liveRoute, spatialReceipt]);

  useEffect(() => {
    const firstFetch = Math.min(...(comparison?.routes ?? []).flatMap((candidate) => candidate.source.trafficSnapshot
      ? [Date.parse(candidate.source.trafficSnapshot.retrievedAt)] : []));
    if (!Number.isFinite(firstFetch)) return;
    const expires = firstFetch + routeUseLimitMs;
    const discard = () => {
      if (Date.now() < expires) return;
      conditionsRequest.current?.abort();
      hotspotRequest.current?.abort();
      setConditions(undefined);
      setHotspots(undefined);
      setComparison(null);
      setRouteId(undefined);
      setScreen("home");
      setStatus("경로 자료의 사용 기한이 지나 새 조회가 필요해요.");
    };
    const timer = window.setTimeout(discard, Math.max(0, expires - Date.now()));
    document.addEventListener("visibilitychange", discard);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", discard); };
  }, [comparison]);

  async function findConditions() {
    if (!route || !routeOrigin || !destination) return;
    if (currentConditions?.status === "ready" && Date.now() - currentConditions.requestedAt < 60_000) return;
    conditionsRequest.current?.abort();
    const job = new AbortController();
    conditionsRequest.current = job;
    setConditions({ routeId: route.id, status: "loading" });
    try {
      const response = await appFetch("/api/route-conditions", { method: "POST", signal: job.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ routeId: route.id, points: weatherPoints(route, routeOrigin.coordinates, destination.coordinates),
          ...(spatialReceipt ? { route, receipt: spatialReceipt } : {}) }) });
      if (!response.ok) throw new Error("Route conditions query failed");
      const result = await response.json() as { weather: RouteWeather; merges: MergeAnalysis };
      if (!job.signal.aborted) setConditions({ routeId: route.id, status: "ready", ...result, requestedAt: Date.now() });
    } catch {
      if (!job.signal.aborted) setConditions({ routeId: route.id, status: "failed" });
    }
  }

  const loadHotspots = useCallback(async (selected: NonNullable<typeof route>) => {
    hotspotRequest.current?.abort();
    const job = new AbortController();
    hotspotRequest.current = job;
    setHotspots({ routeId: selected.id, status: "loading" });
    try {
      const response = await appFetch("/api/accident-hotspots", { method: "POST", signal: job.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths: selected.segments.map((segment) => segment.coordinates) }) });
      if (!response.ok) throw new Error("Hotspot query failed");
      const result = await response.json() as HotspotQuery;
      if (!job.signal.aborted) setHotspots({ routeId: selected.id, status: "ready", result });
    } catch {
      if (!job.signal.aborted) setHotspots({ routeId: selected.id, status: "failed" });
    }
  }, []);

  const reroute = useCallback(async (fix: GpsFix, signal: AbortSignal): Promise<RerouteResult> => {
    if (!destination || signal.aborted) return { accepted: false, upstreamRequests: 0 };
    const start = { lat: fix.lat, lon: fix.lon };
    const response = await tmapRequest({ mode: "route", start, end: destination.coordinates }, signal);
    const result = await response.json() as RouteComparison;
    const upstreamRequests = Number.isSafeInteger(result.upstreamRequests) && result.upstreamRequests! >= 0 ? result.upstreamRequests! : null;
    if (!response.ok || signal.aborted || !Array.isArray(result.routes) || !Array.isArray(result.issues)) return { accepted: false, upstreamRequests };
    const ranked = recommendRoutes(result.routes, savedPreferences);
    const selected = ranked.entries.find((entry) => entry.route.id === ranked.preferredId)?.route;
    if (!selected || signal.aborted) return { accepted: false, upstreamRequests };
    conditionsRequest.current?.abort();
    setConditions(undefined);
    setDriveRoads(undefined);
    setRerouteOrigin({ routeId: selected.id, place: { id: `reroute:${selected.id}`, name: "재탐색 시작 위치", address: "",
      coordinates: start } });
    setComparison(result);
    setRouteId(selected.id);
    void loadHotspots(selected);
    return { accepted: true, upstreamRequests };
  }, [destination, savedPreferences, loadHotspots]);

  useEffect(() => {
    if (previousScreen.current !== screen) {
      previousScreen.current = screen;
      heading.current?.focus();
    }
  }, [screen]);

  function navigate(next: Screen) {
    setLiveDrive(false);
    cancelLocation();
    routeRequest.current?.abort();
    setComparing(false);
    setStatus("");
    setError("");
    setScreen(next);
  }

  async function findRoutes(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!origin || !destination) {
      setError("검색 결과에서 출발지와 목적지를 선택해 주세요.");
      return;
    }
    if (origin.coordinates.lat === destination.coordinates.lat && origin.coordinates.lon === destination.coordinates.lon) {
      setError("출발지와 목적지는 서로 다른 장소로 골라 주세요.");
      return;
    }
    navigate("compare");
    setRerouteOrigin(undefined);
    setComparison(null);
    conditionsRequest.current?.abort();
    setConditions(undefined);
    setRouteId(undefined);
    setComparing(true);
    const job = new AbortController();
    routeRequest.current = job;
    try {
      const response = await tmapRequest({ mode: "route", start: origin.coordinates, end: destination.coordinates }, job.signal);
      const result = await response.json() as RouteComparison;
      if (job.signal.aborted) return;
      if (!Array.isArray(result.routes) || !Array.isArray(result.issues)) {
        setError("자동차 경로를 불러올 수 없어요. 다시 시도해 주세요.");
        return;
      }
      setComparison(result);
      setSavedPreferences(readPreferences());
      setRouteId(undefined);
    } catch {
      if (!job.signal.aborted) setError("자동차 경로를 불러올 수 없어요. 다시 시도해 주세요.");
    } finally {
      if (!job.signal.aborted) setComparing(false);
    }
  }

  function cancelLocation() {
    locationJob.current?.abort();
    locationJob.current = null;
    setLocating(false);
  }

  function editField(id: FieldId, value: PlaceFieldValue) {
    if (id === "origin") cancelLocation();
    setFields((current) => ({ ...current, [id]: value }));
    setError("");
    setStatus("");
  }

  function selectPlace(id: FieldId, place: Place) {
    editField(id, { mode: fields[id].mode, query: place.name, place });
    setMapFocus(id);
  }

  function swapPlaces() {
    cancelLocation();
    setFields((current) => ({ origin: current.destination, destination: current.origin }));
    setMapFocus((current) => current === "origin" ? "destination" : "origin");
    setError("");
    setStatus("출발지와 목적지를 바꿨어요.");
  }

  function locateOrigin() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setError("현재 위치 조회에는 위치 기능을 지원하는 브라우저와 HTTPS 또는 localhost가 필요해요.");
      return;
    }
    cancelLocation();
    setError("");
    setStatus("현재 위치를 확인하는 중이에요.");
    setLocating(true);
    const job = new AbortController();
    locationJob.current = job;
    navigator.geolocation.getCurrentPosition(async ({ coords, timestamp }) => {
      if (job.signal.aborted) return;
      const point = readCoordinates(coords.latitude, coords.longitude);
      if (!point || !Number.isFinite(timestamp) || Date.now() - timestamp > initialActionMargin.gpsMaxAgeMs
        || timestamp > Date.now() + 1000) {
        cancelLocation();
        setStatus("");
        setError("위치 좌표를 확인할 수 없어요. 출발지를 직접 검색해 주세요.");
        return;
      }
      let address = "";
      try {
        const [place] = await lookup({ mode: "coordinates", point }, job.signal);
        address = place?.address ?? "";
      } catch { /* Preserve the browser location when address lookup fails. */ }
      if (job.signal.aborted) return;
      const accuracy = locationAccuracy(coords.accuracy) ?? undefined;
      const place = { id: `gps:${point.lat}:${point.lon}`, name: "현재 위치", address, coordinates: point, accuracy };
      setFields((current) => ({ ...current, origin: { mode: "poi", query: place.name, place } }));
      setMapFocus("origin");
      setActiveField("origin");
      cancelLocation();
      setStatus(accuracy !== undefined && accuracy > 100
        ? `위치 오차가 약 ${Math.round(accuracy)}m예요. 지도에서 확인하거나 정확한 출발지를 검색해 주세요.`
        : address ? "현재 위치를 출발지로 설정했어요." : "현재 위치를 설정했어요. 주소를 확인할 수 없어 좌표를 표시해요.");
    }, ({ code }) => {
      if (job.signal.aborted) return;
      cancelLocation();
      setStatus("");
      const reason = locationErrorStatus(code);
      setError(reason === "denied" ? "브라우저가 위치 접근을 거부했어요. 사이트와 iPhone의 위치 설정을 확인한 뒤 ‘현재 위치’를 다시 누르세요."
        : reason === "timeout" ? "위치 조회 시간이 초과됐어요. 다시 시도하거나 출발지를 검색해 주세요."
          : "현재 위치를 찾을 수 없어요. 위치 서비스 상태를 확인해 주세요.");
    }, locationOptions);
  }

  function openSettings() {
    if (screen === "settings") return;
    setSettingsReturn(screen);
    setPreferences(readPreferences());
    navigate("settings");
  }

  function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences));
      setSavedPreferences(preferences);
      if (settingsReturn === "compare") setRouteId(undefined);
      else if ((settingsReturn === "detail" || settingsReturn === "drive") && selectedId) setRouteId(selectedId);
      navigate(settingsReturn);
      setStatus("운전자 설정을 이 브라우저에 저장했어요.");
    } catch {
      setError("브라우저에 설정을 저장할 수 없어요. 저장소 접근을 확인해 주세요.");
    }
  }

  const title = {
    home: "편한 길 찾기", compare: "경로 비교", detail: "경로 상세", settings: "운전자 설정", drive: "경로 안내 미리보기",
  }[screen];
  const showingLiveDrive = screen === "drive" && liveDrive;

  return (
    <div className="navigation-app" data-theme={theme} data-screen={screen}
      data-map-expanded={mapExpanded || undefined} data-live-drive={showingLiveDrive || undefined}>
      <header className="app-header">
        <div className="header-inner">
          <button type="button" className="brand" onClick={() => navigate("home")} aria-label="R.D.N 메인 화면">
            <span className="brand-mark"><Icon name="logo" size={24} /></span>
            <span><strong>R.D.N</strong><small>Rookie Driver Navigation</small></span>
          </button>
          <nav className="header-nav" aria-label="주 메뉴">
            <Button variant={screen === "settings" ? "quiet" : "secondary"} onClick={() => navigate("home")}
              aria-current={screen === "home" ? "page" : undefined}><Icon name="route" size={18} />길 찾기</Button>
            <Button variant={screen === "settings" ? "secondary" : "quiet"} onClick={openSettings}
              aria-current={screen === "settings" ? "page" : undefined}><Icon name="settings" size={18} />운전자 설정</Button>
          </nav>
          <select className="theme-select" aria-label="화면 테마" value={theme}
            onChange={(event) => {
              const nextTheme = event.target.value as ReturnType<typeof readTheme>;
              setSelectedTheme(nextTheme);
              try { localStorage.setItem(themeKey, nextTheme); } catch { /* Apply for this session. */ }
            }}>
            <option value="system">자동</option>
            <option value="light">주간</option>
            <option value="dark">야간</option>
          </select>
        </div>
      </header>

      <main className="workspace" aria-labelledby="screen-title">
        {network !== "online" && <p role="status" className="network-status">{networkMessage[network]}</p>}
        <div className="screen-header">
          <div>
            {screen !== "home" && <Button variant="quiet" className="back-button" onClick={() => navigate(
              screen === "settings" ? settingsReturn : screen === "detail" ? "compare" : screen === "drive" ? "detail" : "home",
            )}><Icon name="back" size={17} />이전 화면</Button>}
            <h1 id="screen-title" ref={heading} tabIndex={-1}>{screen === "drive" && liveDrive ? "실시간 주행" : title}</h1>
            {screen === "home" && <p>장소명, 주소 또는 WGS84 좌표로 전국의 출발지와 목적지를 찾으세요.</p>}
            {(screen === "compare" || screen === "detail" || (screen === "drive" && !showingLiveDrive)) &&
              <p>{origin?.name} <span aria-hidden="true">→</span> {destination?.name} · TMAP 자동차 경로</p>}
          </div>
          {!showingLiveDrive && <div className="coverage"><Icon name="pin" size={18} />{serviceArea.label}</div>}
        </div>
        {screen === "home" && <aside className="home-voice-guide" aria-label="iPhone 음성 안내">
          <strong>iPhone 음성 안내 · 무음 모드 해제</strong>
          <p>음성 안내를 들으려면 주행 전에 iPhone의 무음 모드를 끄고, 주행 화면에서 한국어 음성 테스트를 해 보세요.</p>
        </aside>}
        <p role="status" className={status ? "status-message" : "sr-only"}>{status}</p>

        {screen === "settings" ? (
          <form className="surface settings-panel" onSubmit={savePreferences}>
            <h2>운전 부담과 도착 시간</h2>
            <p className="muted">이 브라우저에 설정을 저장하고 TMAP 후보의 추천 순서에 반영해요. 비보호 좌회전은 후보 전체에서 검증된 자료가 필요해요.</p>
            {burdenOptions.map(({ id, label }) => (
              <fieldset className="setting-row" key={id}>
                <legend>{label}</legend>
                <div className="segmented">
                  {burdenLevels.map((level) => <label key={level}>
                    <input type="radio" name={id} value={level} checked={preferences[id] === level}
                      onChange={() => setPreferences({ ...preferences, [id]: level })} />
                    <span>{level}</span>
                  </label>)}
                </div>
              </fieldset>
            ))}
            <div className="setting-time">
              <label htmlFor="extra-minutes">추가 소요시간 허용 범위</label>
              <select id="extra-minutes" value={preferences.extraMinutes}
                onChange={(event) => setPreferences({ ...preferences, extraMinutes: Number(event.target.value) })}>
                {timeOptions.map((minutes) => <option value={minutes} key={minutes}>{minutes === 0 ? "추가 시간 허용 안 함" : `최대 ${minutes}분`}</option>)}
              </select>
            </div>
            {error && <p role="alert" className="form-error">{error}</p>}
            <Button type="submit" variant="primary"><Icon name="check" />설정 저장</Button>
          </form>
        ) : (
          <div className="workspace-grid">
            <div className="controls-column">
              {(screen === "home" || screen === "compare" || screen === "detail") &&
                <button className="sheet-toggle" type="button" aria-controls="workspace-map" aria-pressed={mapExpanded}
                  onClick={() => setMapExpanded((value) => !value)}>지도 크게 보기</button>}
              {screen === "home" && (
                <>
                  <form className="surface search-panel" onSubmit={findRoutes}>
                    <div className="panel-heading">
                      <span className="feature-icon"><Icon name="route" /></span>
                      <div><h2>출발지와 목적지</h2><p>검색 방법을 고르고 결과를 선택해 주세요.</p></div>
                    </div>
                    <div className="places">
                      <PlaceField id="origin" label="출발지" value={fields.origin} onChange={(value) => editField("origin", value)}
                        onSelect={(place) => selectPlace("origin", place)} onActivate={() => setActiveField("origin")} />
                      <PlaceField id="destination" label="목적지" value={fields.destination} onChange={(value) => editField("destination", value)}
                        onSelect={(place) => selectPlace("destination", place)} onActivate={() => setActiveField("destination")} />
                    </div>
                    <div className="search-tools">
                      <Button onClick={locateOrigin} disabled={locating}>
                        <Icon name="locate" size={18} />{locating ? "위치 확인 중" : "현재 위치"}
                      </Button>
                      <Button onClick={swapPlaces}
                        aria-label="출발지와 목적지 바꾸기" title="출발지와 목적지 바꾸기"><Icon name="swap" size={18} /></Button>
                    </div>
                    {error && <p role="alert" className="form-error">{error}</p>}
                    <Button type="submit" variant="primary" className="full-width"><Icon name="navigation" />자동차 경로 찾기</Button>
                  </form>
                  <SearchHistory target={activeField} onReuse={(entry) => editField(activeField, { ...entry, place: null })} />
                </>
              )}
              {screen === "compare" && (
                <section className="route-list" aria-label="실제 자동차 경로 후보">
                  {comparing && <div className="surface detail-panel" role="status">TMAP 경로를 비교하고 있어요…</div>}
                  {!!comparison?.routes.length && <p className="muted">{sharedFactors.length
                    ? `비교에 사용한 공통 항목 · ${sharedFactors.map((factor) => difficultyLabels[factor]).join(", ")}`
                    : "충분히 확인된 공통 항목이 없어 난이도 점수로 비교할 수 없어요."}</p>}
                  {!!recommendation.entries.length && <>
                    <p className="muted">TMAP이 반환한 후보를 재정렬했어요. 추가 시간은 가장 빠른 후보 기준 최대 {savedPreferences.extraMinutes}분이에요.</p>
                    {!!recommendation.limits.length && <ul className="muted route-issues">
                      {recommendation.limits.map((limit) => <li key={limit}>{limit}</li>)}
                    </ul>}
                  </>}
                  {recommendation.entries.map((entry) => <RouteCard key={entry.route.id} route={entry.route} difficulty={entry.difficulty}
                    recommendation={entry} selected={selectedId === entry.route.id} onSelect={() => setRouteId(entry.route.id)} />)}
                  {route && <Button variant="primary" onClick={() => navigate("detail")}><Icon name="route" />선택 경로 상세 보기</Button>}
                  {!!comparison?.issues.length && <section className="surface detail-panel">
                    <h2>조회 결과 안내</h2>
                    <ul className="route-issues">
                      {comparison.issues.map((issue) => <li key={issue.option}>
                        <strong>{routeOptionNames[issue.option]}</strong><span>{routeIssuesMessage(issue)}</span>
                      </li>)}
                    </ul>
                  </section>}
                  {error && <p role="alert" className="form-error">{error}</p>}
                  {!comparing && (!comparison || !!comparison.issues.length) && <Button onClick={() => void findRoutes()}>경로 다시 조회</Button>}
                </section>
              )}
              {screen === "detail" && route && <>
                <RouteDetail key={`detail:${route.id}`} route={route} difficulty={selectedEntry.difficulty}
                  recommendation={selectedEntry} onPreview={() => navigate("drive")} merges={merges} />
                <AccidentHotspotsPanel state={currentHotspots} onQuery={() => void loadHotspots(route)} />
                <RouteConditionsPanel key={`conditions:${route.id}`} route={route} state={currentConditions}
                  onQuery={() => void findConditions()}
                  freezing={currentHotspots?.status === "ready" && currentHotspots.result.groups.some((group) =>
                    group.members.some((zone) => zone.product === "freezing"))} />
              </>}
              {screen === "drive" && route && (liveDrive
                ? <>
                  <LiveDrive route={route} merges={merges} notices={merges?.notices} onReroute={reroute} isReroute={rerouteOrigin?.routeId === route.id}
                    onVehicle={setVehicle} onExit={() => setLiveDrive(false)} onEnd={() => navigate("home")} />
                  {rerouteOrigin?.routeId === route.id && <details className="route-data drive-hotspots">
                    <summary>재탐색 경로의 과거 사고다발지역</summary>
                    <AccidentHotspotsPanel state={currentHotspots} onQuery={() => void loadHotspots(route)} />
                  </details>}
                </>
                : <>
                  <Button variant="primary" onClick={() => { setFollowVehicle(true); setLiveDrive(true); }}>실시간 주행 화면 열기</Button>
                  <RoutePreview key={route.id} route={route} merges={merges} />
                </>)}
            </div>
            <div className="map-column" id="workspace-map">
              <TmapMap theme={theme} origin={screen === "home" ? origin : routeOrigin} destination={destination} focused={mapFocus} onFocus={setMapFocus}
                route={screen === "home" ? null : route}
                vehicle={screen === "drive" && liveDrive ? vehicle : null} followVehicle={liveDrive && followVehicle}
                onMapInteraction={liveDrive ? stopFollowing : undefined}
                onResumeFollow={screen === "drive" && liveDrive ? () => setFollowVehicle(true) : undefined}
                hotspots={(screen === "detail" || (screen === "drive" && Boolean(rerouteOrigin)))
                  && currentHotspots?.status === "ready" ? currentHotspots.result.groups : undefined} />
            </div>
          </div>
        )}
        <PwaControls driving={screen === "drive" && liveDrive} />
      </main>
    </div>
  );
}
