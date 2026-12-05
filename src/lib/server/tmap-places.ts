import "server-only";
import { readCoordinates, type Coordinates, type Place } from "../places";
import { tmapCredential } from "./env";
import { numericCode, record, requestUpstream, type Inspection } from "./upstream";

type Query = { mode: "poi" | "address"; query: string } | { mode: "coordinates"; point: Coordinates };
const policy = { budget: 300, cacheMs: 0, retryGet: true };
const mapPolicy = { budget: 100, cacheMs: 0, retryGet: false };
const coordinateType = "WGS84GEO";

function string(value: unknown) {
  return typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function joined(...values: unknown[]) {
  return values.map(string).filter(Boolean).join(" ");
}

function hyphen(main: unknown, sub: unknown) {
  return [string(main), string(sub)].filter((part) => part && part !== "0").join("-");
}

function array(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function readPoi(body: unknown): Place[] | null {
  const result = record(record(body)?.searchPoiInfo);
  if (!result) return null;
  const items = record(result.pois)?.poi;
  if (!Array.isArray(items)) return Number(result.totalCount) === 0 ? [] : null;
  return items.flatMap((item): Place[] => {
    const poi = record(item);
    if (!poi) return [];
    const name = string(poi.name);
    const coordinates = readCoordinates(poi.frontLat, poi.frontLon) ?? readCoordinates(poi.noorLat, poi.noorLon);
    if (!name || !coordinates) return [];
    const addresses = array(record(poi.newAddressList)?.newAddress);
    const roadAddress = string(record(addresses[0])?.fullAddressRoad);
    const district = joined(poi.upperAddrName, poi.middleAddrName);
    const address = roadAddress || (string(poi.roadName)
      ? joined(district, poi.roadName, hyphen(poi.firstBuildNo, poi.secondBuildNo))
      : joined(district, poi.lowerAddrName, poi.detailAddrname, hyphen(poi.firstNo, poi.secondNo)));
    return [{ id: `poi:${string(poi.pkey) || string(poi.id)}:${coordinates.lat}:${coordinates.lon}`, name, address, coordinates }];
  });
}

function readAddress(body: unknown): Place[] | null {
  const result = record(record(body)?.coordinateInfo);
  if (!result) return null;
  if (!Array.isArray(result.coordinate)) return Number(result.totalCount) === 0 ? [] : null;
  return result.coordinate.flatMap((item): Place[] => {
    const row = record(item);
    if (!row) return [];
    const street = readCoordinates(row.newLat, row.newLon);
    const coordinates = street ?? readCoordinates(row.lat, row.lon);
    if (!coordinates) return [];
    const district = joined(row.city_do, row.gu_gun, row.eup_myun);
    const address = street ? joined(district, row.newRoadName, row.newBuildingIndex)
      : joined(district, row.legalDong, row.ri, row.bunji);
    if (!address) return [];
    return [{ id: `address:${coordinates.lat}:${coordinates.lon}`, name: address, address, coordinates }];
  });
}

function readReverse(body: unknown, point: Coordinates): Place[] | null {
  const info = record(record(body)?.addressInfo);
  if (!info) return null;
  const address = string(info.fullAddress);
  return address ? [{ id: `coordinate:${point.lat}:${point.lon}`, name: address, address, coordinates: point }] : [];
}

function inspectTmapPayload(body: unknown): Inspection | null {
  const root = record(body);
  const error = record(root?.error);
  const code = numericCode(error?.code ?? root?.code);
  return error || code ? { status: "service_error", serviceCode: code } : null;
}

export async function lookupPlaces(input: Query) {
  const credential = tmapCredential();
  if ("issue" in credential) return { configuration: credential.issue };

  let path: string;
  let parameters: Record<string, string>;
  let read: (body: unknown) => Place[] | null;
  switch (input.mode) {
    case "poi":
      path = "pois";
      parameters = { searchKeyword: input.query, radius: "0", resCoordType: coordinateType, reqCoordType: coordinateType, count: "8" };
      read = readPoi;
      break;
    case "address":
      path = "geo/fullAddrGeo";
      parameters = { fullAddr: input.query, addressFlag: "F00", coordType: coordinateType, count: "8" };
      read = readAddress;
      break;
    case "coordinates":
      path = "geo/reversegeocoding";
      parameters = { lat: String(input.point.lat), lon: String(input.point.lon), coordType: coordinateType, addressType: "A10" };
      read = (body) => readReverse(body, input.point);
  }
  const url = new URL(`https://apis.openapi.sk.com/tmap/${path}`);
  url.search = new URLSearchParams({ version: "1", ...parameters }).toString();
  const request = new Request(url, { headers: { appKey: credential.key, Accept: "application/json" } });
  const result = await requestUpstream({
    source: input.mode === "poi" ? "tmap-poi" : "tmap-geocoding", request, policy,
    inspect(body) {
      const error = inspectTmapPayload(body);
      if (error) return error;
      const places = read(body);
      return { status: places === null ? "invalid_response" : places.length ? "ok" : "no_data", serviceCode: null };
    },
  });
  const places = result.observation.status === "ok" ? read(result.data) ?? [] : [];
  return { observation: result.observation, places: [...new Map(places.map((place) => [place.id, place])).values()] };
}

export async function loadStaticMap(point: Coordinates, zoom: number, mark: boolean, width: number, height: number) {
  const credential = tmapCredential();
  if ("issue" in credential) return { configuration: credential.issue };
  const url = new URL("https://apis.openapi.sk.com/tmap/staticMap");
  url.search = new URLSearchParams({
    version: "1", appKey: credential.key, coordType: coordinateType, latitude: String(point.lat),
    longitude: String(point.lon), zoom: String(zoom), width: String(width), height: String(height), format: "PNG",
  }).toString();
  if (mark) url.searchParams.set("markers", `${point.lon},${point.lat}`);
  return requestUpstream({
    source: "tmap-static-map", request: new Request(url), policy: mapPolicy, readPng: true,
    inspect(body) {
      if (body instanceof ArrayBuffer && body.byteLength > 8) return { status: "ok", serviceCode: null };
      return inspectTmapPayload(body) ?? { status: "invalid_response", serviceCode: null };
    },
  });
}

export async function lookupDistrict(point: Coordinates) {
  const credential = tmapCredential();
  if ("issue" in credential) return null;
  const url = new URL("https://apis.openapi.sk.com/tmap/geo/reversegeocoding");
  url.search = new URLSearchParams({ version: "1", lat: String(point.lat), lon: String(point.lon),
    coordType: coordinateType, addressType: "A00" }).toString();
  const read = (body: unknown) => {
    const value = string(record(record(body)?.addressInfo)?.legalDongCode);
    return /^\d{10}$/.test(value) && value.slice(2, 5) !== "000" ? value.slice(0, 5) : null;
  };
  const result = await requestUpstream({
    source: "tmap-geocoding", policy: { ...policy, retryGet: false },
    request: new Request(url, { headers: { appKey: credential.key, Accept: "application/json" } }),
    inspect: (body) => inspectTmapPayload(body) ?? { status: read(body) ? "ok" : "no_data", serviceCode: null },
  });
  return result.observation.status === "ok" ? read(result.data) : null;
}
