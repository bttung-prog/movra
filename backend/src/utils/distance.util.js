import logger from "../configs/logger.js";
import {
  DEFAULT_ROUTING_CACHE_TTL_MS,
  DEFAULT_ROUTING_FALLBACK_FACTOR,
  DEFAULT_ROUTING_TIMEOUT_MS,
  DEFAULT_TRACKASIA_DIRECTION_URL,
  DEFAULT_TRACKASIA_MODE,
  EARTH_RADIUS_KM,
  ROUTING_CACHE_COORDINATE_PRECISION,
  ROUTING_CACHE_MAX_ENTRIES,
  ROUTING_PROVIDERS,
} from "../constants/route/routing.js";

const drivingDistanceCache = new Map();

const parsePositiveNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseNonNegativeNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

const formatCoordinatePair = (location) =>
  `${Number(location.latitude).toFixed(ROUTING_CACHE_COORDINATE_PRECISION)},${Number(location.longitude).toFixed(ROUTING_CACHE_COORDINATE_PRECISION)}`;

const buildCacheKey = ({ provider, mode, origin, destination }) =>
  `${provider}|${mode}|${formatCoordinatePair(origin)}|${formatCoordinatePair(destination)}`;

/**
 * Resolves the active routing provider.
 * Always forces `haversine` under `NODE_ENV=test` so unit/integration tests stay offline.
 */
const resolveRoutingProvider = () => {
  if (process.env.NODE_ENV === "test") {
    return ROUTING_PROVIDERS.HAVERSINE;
  }

  return String(process.env.ROUTING_PROVIDER || ROUTING_PROVIDERS.TRACKASIA)
    .trim()
    .toLowerCase();
};

/**
 * Retrieves a cached driving distance if present and not expired.
 * Performs lazy expiration by deleting stale entries on read.
 */
const getCachedDistanceKm = (cacheKey) => {
  const entry = drivingDistanceCache.get(cacheKey);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    drivingDistanceCache.delete(cacheKey);
    return null;
  }

  return entry.distanceKm;
};

/**
 * Stores a driving distance in the bounded in-memory TTL cache.
 * Evicts the oldest inserted entry (FIFO via Map insertion order) when capacity is reached.
 */
const setCachedDistanceKm = (cacheKey, distanceKm, ttlMs) => {
  if (ttlMs <= 0) return;

  // Enforce upper bound to prevent unbounded memory growth under diverse coordinates.
  if (
    !drivingDistanceCache.has(cacheKey) &&
    drivingDistanceCache.size >= ROUTING_CACHE_MAX_ENTRIES
  ) {
    const oldestKey = drivingDistanceCache.keys().next().value;
    if (oldestKey !== undefined) {
      drivingDistanceCache.delete(oldestKey);
    }
  }

  drivingDistanceCache.set(cacheKey, {
    distanceKm,
    expiresAt: Date.now() + ttlMs,
  });
};

/**
 * Extracts total road distance in kilometers from a TrackAsia Directions v2 JSON response.
 *
 * @param {Object} data - Parsed TrackAsia response body.
 * @returns {number|null} Distance in kilometers, or `null` if no valid route distance exists.
 *
 * @description
 * Supports both Google-compatible leg objects (`distance.value` in meters) and flat numeric
 * meter fields (`distance`). Sums all legs of the primary route first; if any leg has an
 * invalid distance, the sum becomes `NaN` so partial/corrupted routes are rejected before
 * falling back to route-level `distance`.
 */
const extractTrackAsiaDistanceKm = (data) => {
  const firstRoute = data?.routes?.[0];
  if (!firstRoute) {
    return null;
  }

  // Prefer summing leg distances when available (standard Directions v2 format).
  const legs = firstRoute.legs;
  if (Array.isArray(legs) && legs.length > 0) {
    const totalMeters = legs.reduce((sum, leg) => {
      const rawMeters =
        typeof leg?.distance === "number" ? leg.distance : leg?.distance?.value;
      const legMeters = Number(rawMeters);
      // Propagate NaN so a partially invalid leg array never produces an underestimated sum.
      if (!Number.isFinite(legMeters) || legMeters < 0) {
        return Number.NaN;
      }
      return sum + legMeters;
    }, 0);

    if (Number.isFinite(totalMeters) && totalMeters >= 0) {
      return totalMeters / 1000;
    }
  }

  // Fallback for responses that expose distance only at the route level.
  const routeMeters = Number(
    typeof firstRoute.distance === "number"
      ? firstRoute.distance
      : firstRoute.distance?.value,
  );
  if (Number.isFinite(routeMeters) && routeMeters >= 0) {
    return routeMeters / 1000;
  }

  return null;
};

/**
 * Clears the in-memory driving distance cache (mainly for tests).
 */
export const clearDrivingDistanceCache = () => {
  drivingDistanceCache.clear();
};

/**
 * Checks whether a location object has finite numeric latitude and longitude.
 */
export const hasValidCoordinates = (location) => {
  return (
    Boolean(location) &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude)
  );
};

/**
 * Rounds distance in kilometers to 2 decimal places.
 */
export const roundDistanceKm = (distanceKm) => {
  return Math.round(Number(distanceKm) * 100) / 100;
};

/**
 * Calculates great-circle (straight-line) distance in kilometers between two geo points using Haversine.
 * Kept for fast warehouse proximity filtering, direct-route tolerance checks, and routing fallback.
 *
 * @param {{ latitude: number, longitude: number }} origin - Starting GPS coordinates.
 * @param {{ latitude: number, longitude: number }} destination - Ending GPS coordinates.
 * @returns {number} Great-circle distance in kilometers (unrounded).
 */
export const calculateHaversineDistanceKm = (origin, destination) => {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(destination.latitude - origin.latitude);
  const longitudeDelta = toRadians(destination.longitude - origin.longitude);

  // Haversine central angle term `a = sin²(Δφ/2) + cos(φ1)·cos(φ2)·sin²(Δλ/2)`.
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(origin.latitude)) *
      Math.cos(toRadians(destination.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;

  return (
    EARTH_RADIUS_KM *
    2 *
    Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
};

/**
 * Calculates road driving distance in kilometers using the configured routing provider
 * (TrackAsia Directions v2), with in-memory TTL caching and automatic fallback.
 *
 * @param {{ latitude: number, longitude: number }} origin - Starting GPS coordinates.
 * @param {{ latitude: number, longitude: number }} destination - Ending GPS coordinates.
 *
 * @returns {Promise<number>} Driving distance in kilometers (unrounded).
 *
 * @description
 * Business Logic:
 * - Short-circuits to `0` when origin and destination coordinates are identical.
 * - Uses pure `haversine` under `NODE_ENV=test` so unit/integration tests stay offline.
 * - Checks the bounded in-memory cache first to keep quote-to-order distances consistent
 *   and avoid duplicate API calls for the same coordinate pair.
 * - Calls TrackAsia Directions v2 with an `AbortSignal.timeout`; on missing key, non-OK HTTP
 *   status, empty routes, or network/timeout errors, logs a sanitized warning (API key redacted)
 *   and falls back to `Haversine * ROUTING_FALLBACK_FACTOR` (default `1.3`).
 */
export const calculateDrivingDistanceKm = async (origin, destination) => {
  // Short-circuit identical points to avoid unnecessary external routing calls.
  if (
    Number(origin.latitude) === Number(destination.latitude) &&
    Number(origin.longitude) === Number(destination.longitude)
  ) {
    return 0;
  }

  const provider = resolveRoutingProvider();
  if (provider === ROUTING_PROVIDERS.HAVERSINE) {
    return calculateHaversineDistanceKm(origin, destination);
  }

  const fallbackFactor = parsePositiveNumber(
    process.env.ROUTING_FALLBACK_FACTOR,
    DEFAULT_ROUTING_FALLBACK_FACTOR,
  );
  const computeFallbackKm = () =>
    calculateHaversineDistanceKm(origin, destination) * fallbackFactor;

  if (provider !== ROUTING_PROVIDERS.TRACKASIA) {
    logger.warn(
      "Unsupported routing provider; falling back to Haversine estimate",
      { provider },
    );
    return computeFallbackKm();
  }

  const apiKey = String(process.env.TRACKASIA_API_KEY || "").trim();
  const mode =
    String(process.env.TRACKASIA_MODE || DEFAULT_TRACKASIA_MODE).trim() ||
    DEFAULT_TRACKASIA_MODE;
  const baseUrl =
    String(
      process.env.TRACKASIA_DIRECTION_URL || DEFAULT_TRACKASIA_DIRECTION_URL,
    ).trim() || DEFAULT_TRACKASIA_DIRECTION_URL;
  const timeoutMs = parsePositiveNumber(
    process.env.ROUTING_TIMEOUT_MS,
    DEFAULT_ROUTING_TIMEOUT_MS,
  );
  const cacheTtlMs = parseNonNegativeNumber(
    process.env.ROUTING_CACHE_TTL_MS,
    DEFAULT_ROUTING_CACHE_TTL_MS,
  );

  if (!apiKey) {
    logger.warn(
      "TRACKASIA_API_KEY is missing; falling back to Haversine estimate",
      { provider, mode },
    );
    return computeFallbackKm();
  }

  // Return cached road distance to avoid duplicate quota usage between pricing quote and order creation.
  const cacheKey = buildCacheKey({ provider, mode, origin, destination });
  if (cacheTtlMs > 0) {
    const cachedDistanceKm = getCachedDistanceKm(cacheKey);
    if (cachedDistanceKm !== null) {
      return cachedDistanceKm;
    }
  }

  try {
    const requestUrl = new URL(baseUrl);
    requestUrl.searchParams.set(
      "origin",
      `${origin.latitude},${origin.longitude}`,
    );
    requestUrl.searchParams.set(
      "destination",
      `${destination.latitude},${destination.longitude}`,
    );
    requestUrl.searchParams.set("mode", mode);
    requestUrl.searchParams.set("key", apiKey);

    const response = await fetch(requestUrl.toString(), {
      method: "GET",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response?.ok) {
      logger.warn(
        "TrackAsia direction request failed; falling back to Haversine estimate",
        {
          status: response?.status,
          mode,
          origin: formatCoordinatePair(origin),
          destination: formatCoordinatePair(destination),
        },
      );
      return computeFallbackKm();
    }

    const data = await response.json();
    const distanceKm = extractTrackAsiaDistanceKm(data);

    if (distanceKm === null) {
      logger.warn(
        "TrackAsia direction returned no valid route distance; falling back to Haversine estimate",
        {
          mode,
          origin: formatCoordinatePair(origin),
          destination: formatCoordinatePair(destination),
        },
      );
      return computeFallbackKm();
    }

    setCachedDistanceKm(cacheKey, distanceKm, cacheTtlMs);
    return distanceKm;
  } catch (error) {
    // Strip the API key from thrown network/URL errors before writing to application logs.
    const safeErrorMessage = String(
      error?.message || "Unknown error",
    ).replaceAll(apiKey, "[REDACTED]");
    logger.warn(
      "TrackAsia direction lookup error; falling back to Haversine estimate",
      {
        error: safeErrorMessage,
        mode,
        origin: formatCoordinatePair(origin),
        destination: formatCoordinatePair(destination),
      },
    );
    return computeFallbackKm();
  }
};
