export const ROUTING_PROVIDERS = Object.freeze({
  TRACKASIA: "trackasia",
  HAVERSINE: "haversine",
});

export const EARTH_RADIUS_KM = 6371;
export const DEFAULT_TRACKASIA_DIRECTION_URL =
  "https://maps.track-asia.com/route/v2/directions/json";
export const DEFAULT_TRACKASIA_MODE = "truck";
export const DEFAULT_ROUTING_TIMEOUT_MS = 5000;
export const DEFAULT_ROUTING_CACHE_TTL_MS = 300000;
export const DEFAULT_ROUTING_FALLBACK_FACTOR = 1.3;
export const ROUTING_CACHE_MAX_ENTRIES = 1000;
export const ROUTING_CACHE_COORDINATE_PRECISION = 5;
