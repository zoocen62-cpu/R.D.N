"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { coordinatesFromText, formatCoordinates, type Coordinates, type Place, type SearchMode } from "@/lib/places";
import { Button, Icon } from "./ui";
import { appFetch } from "@/lib/browser-network";

export type FieldId = "origin" | "destination";
export type PlaceFieldValue = { mode: SearchMode; query: string; place: Place | null };
export type RecentQuery = { mode: SearchMode; query: string };

export const emptyField: PlaceFieldValue = { mode: "poi", query: "", place: null };
const modes = { poi: "장소명", address: "주소", coordinates: "좌표" } as const;
const historyKey = "rdn-location-searches-v1";
const historyEvent = "rdn-location-search-history-changed";

export async function tmapRequest(input: object, signal?: AbortSignal) {
  return appFetch("/api/tmap", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input), signal,
  });
}

class PlaceLookupError extends Error {
  constructor(readonly code: string) { super(code); }
}

export async function lookup(input: RecentQuery | { mode: "coordinates"; point: Coordinates }, signal?: AbortSignal) {
  const point = input.mode === "coordinates" && ("point" in input ? input.point : coordinatesFromText(input.query));
  const body = point ? { mode: "coordinates", ...point } : input;
  const response = await tmapRequest(body, signal);
  const payload = await response.json();
  if (!response.ok) throw new PlaceLookupError(String(payload.error ?? ""));
  return payload.places as Place[];
}

function searchMessage(error: unknown) {
  if (error instanceof PlaceLookupError) {
    if (error.code === "rate_limited") return "검색 요청이 많아요. 잠시 후 다시 시도해 주세요.";
    if (error.code === "timeout") return "검색 응답이 늦어지고 있어요. 다시 시도해 주세요.";
    if (["authentication_error", "provider_unavailable"].includes(error.code)) return "TMAP 검색 서비스 설정을 확인해야 해요.";
  }
  return "검색 서비스에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.";
}

function snapshot() {
  try { return localStorage.getItem(historyKey) ?? ""; } catch { return ""; }
}

function parseHistory(raw: string): RecentQuery[] {
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter((entry): entry is RecentQuery => entry && typeof entry.query === "string"
      && entry.query.length <= 100 && (entry.mode === "poi" || entry.mode === "address")).slice(0, 8);
  } catch { return []; }
}

function subscribe(listener: () => void) {
  window.addEventListener(historyEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(historyEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

function writeHistory(history: RecentQuery[]) {
  try {
    if (history.length) localStorage.setItem(historyKey, JSON.stringify(history));
    else localStorage.removeItem(historyKey);
    window.dispatchEvent(new Event(historyEvent));
  } catch { /* Search works when storage is disabled. */ }
}

export function saveQuery(entry: RecentQuery) {
  // Store user-entered words only. GPS, entered coordinates and provider results are excluded.
  if (entry.mode === "coordinates") return;
  const query = entry.query.trim();
  if (query) writeHistory([{ ...entry, query }, ...parseHistory(snapshot())
    .filter((previous) => previous.mode !== entry.mode || previous.query !== query)].slice(0, 8));
}

export function SearchHistory({ target, onReuse }: { target: FieldId; onReuse: (query: RecentQuery) => void }) {
  const history = parseHistory(useSyncExternalStore(subscribe, snapshot, () => ""));
  if (!history.length) return null;

  return (
    <section className="surface search-history" aria-label="최근 검색">
      <div className="history-heading">
        <h2>최근 검색</h2>
        <Button variant="quiet" onClick={() => writeHistory([])}>전체 삭제</Button>
      </div>
      <p className="muted">선택하면 {target === "origin" ? "출발지" : "목적지"}를 다시 검색해요.</p>
      <ul>
        {history.map((entry, index) => (
          <li key={`${entry.mode}:${entry.query}`}>
            <Button onClick={() => onReuse(entry)}><Icon name="pin" size={15} />{entry.query}</Button>
            <Button variant="quiet" onClick={() => writeHistory(history.filter((_, i) => i !== index))}
              aria-label={`${entry.query} 기록 삭제`}>삭제</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PlaceField({
  id, label, value, onChange, onSelect, onActivate,
}: {
  id: FieldId; label: string; value: PlaceFieldValue;
  onChange: (value: PlaceFieldValue) => void; onSelect: (place: Place) => void; onActivate: () => void;
}) {
  const [composing, setComposing] = useState(false);
  const [retry, setRetry] = useState(0);
  const [completed, setCompleted] = useState<{ key: string; places?: Place[]; error?: string }>();
  const query = value.query.trim();
  const mode = value.mode;
  const badCoordinates = mode === "coordinates" && query.length > 0 && !coordinatesFromText(query);
  const active = !composing && !value.place && query.length >= 2 && !badCoordinates;
  const key = `${mode}:${query}:${retry}`;
  const result = active && completed?.key === key ? completed : undefined;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const places = await lookup({ mode, query }, controller.signal);
        if (!controller.signal.aborted) setCompleted({ key, places });
      } catch (error) {
        if (!controller.signal.aborted) setCompleted({ key, error: searchMessage(error) });
      }
    }, 420);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [active, key, mode, query]);

  const placeholder = mode === "poi" ? "장소명 검색" : mode === "address" ? "도로명 또는 지번 주소" : "위도, 경도";
  return (
    <div className="place-field" onFocus={onActivate}>
      <div className="place-heading">
        <label htmlFor={id}>{label}</label>
        <select aria-label={`${label} 검색 방법`} value={mode}
          onChange={(event) => onChange({ mode: event.target.value as SearchMode, query: "", place: null })}>
          {Object.entries(modes).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        </select>
      </div>
      <div className="place-input">
        <Icon name={id === "origin" ? "origin" : "pin"} />
        <input id={id} value={value.query} autoComplete="off" placeholder={placeholder}
          maxLength={100} aria-describedby={`${id}-feedback`}
          onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
          onKeyDown={(event) => { if (event.key === "Enter" && !value.place) event.preventDefault(); }}
          onChange={(event) => onChange({ ...value, query: event.target.value, place: null })} />
        {value.query && <button type="button" className="clear-field" aria-label={`${label} 지우기`}
          onClick={() => onChange({ ...value, query: "", place: null })}>×</button>}
      </div>
      <div id={`${id}-feedback`} aria-live="polite">
        {value.place && <div className="place-details">
          <span>{value.place.address || "주소 정보 없음"}</span>
          <small>위도, 경도 {formatCoordinates(value.place.coordinates)}</small>
          {value.place.accuracy !== undefined && <small>위치 정확도 약 {Math.round(value.place.accuracy)}m</small>}
        </div>}
        {badCoordinates && <p className="lookup-message">위도, 경도 순서로 입력해 주세요. 예: 37.5665, 126.9780</p>}
        {active && !result && <p className="lookup-message">검색 중…</p>}
        {result?.error && <div className="lookup-message lookup-error">{result.error}
          <Button variant="quiet" onClick={() => setRetry((count) => count + 1)}>다시 시도</Button></div>}
        {result?.places?.length === 0 && <p className="lookup-message">검색 결과가 없어요.</p>}
      </div>
      {!!result?.places?.length && <ul className="place-results" aria-label={`${label} 검색 결과`}>
        {result.places.map((place) => (
          <li key={place.id}>
            <button type="button" onClick={() => { saveQuery({ mode, query }); onSelect(place); }}>
              <Icon name="pin" size={17} />
              <span><strong>{place.name}</strong><span>{place.address || "주소 정보 없음"}</span>
                <small>위도, 경도 {formatCoordinates(place.coordinates)}</small></span>
            </button>
          </li>
        ))}
      </ul>}
    </div>
  );
}
