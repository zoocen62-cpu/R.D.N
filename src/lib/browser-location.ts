export const locationOptions: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 0,
  timeout: 10_000,
};

export function locationErrorStatus(code: number) {
  return code === 1 ? "denied" : code === 3 ? "timeout" : "unavailable";
}

export function locationAccuracy(accuracy: number) {
  return Number.isFinite(accuracy) && accuracy >= 0 ? Math.ceil(accuracy) : null;
}
