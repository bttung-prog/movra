import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  warn: vi.fn(),
}));

vi.mock("../../../src/configs/logger.js", () => ({
  default: {
    warn: mocks.warn,
  },
}));

import {
  calculateDrivingDistanceKm,
  calculateHaversineDistanceKm,
  clearDrivingDistanceCache,
  roundDistanceKm,
} from "../../../src/utils/distance.util.js";

const ORIGIN = { latitude: 10.7769, longitude: 106.7009 };
const DESTINATION = { latitude: 10.8185, longitude: 106.6519 };

const stubTrackAsiaEnv = (overrides = {}) => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("ROUTING_PROVIDER", "trackasia");
  vi.stubEnv("TRACKASIA_API_KEY", "test-trackasia-key");
  vi.stubEnv("TRACKASIA_MODE", "truck");
  vi.stubEnv(
    "TRACKASIA_DIRECTION_URL",
    "https://maps.track-asia.com/route/v2/directions/json",
  );
  vi.stubEnv("ROUTING_TIMEOUT_MS", "5000");
  vi.stubEnv("ROUTING_CACHE_TTL_MS", "300000");
  vi.stubEnv("ROUTING_FALLBACK_FACTOR", "1.3");

  for (const [key, value] of Object.entries(overrides)) {
    vi.stubEnv(key, value);
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  clearDrivingDistanceCache();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("calculateDrivingDistanceKm", () => {
  it("returns 0 immediately for identical coordinates without calling fetch", async () => {
    stubTrackAsiaEnv();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const distance = await calculateDrivingDistanceKm(ORIGIN, ORIGIN);

    expect(distance).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("defaults to pure Haversine in NODE_ENV=test without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const distance = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(distance).toBeCloseTo(
      calculateHaversineDistanceKm(ORIGIN, DESTINATION),
      6,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("queries TrackAsia Directions API v2 with mode=truck and converts meters to km", async () => {
    stubTrackAsiaEnv();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        routes: [
          {
            legs: [
              { distance: { value: 6450, text: "6.5 km" } },
              { distance: { value: 1050, text: "1.1 km" } },
            ],
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const distance = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(distance).toBe(7.5);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [requestedUrl, requestOptions] = fetchMock.mock.calls[0];
    const parsedUrl = new URL(requestedUrl);
    expect(`${parsedUrl.origin}${parsedUrl.pathname}`).toBe(
      "https://maps.track-asia.com/route/v2/directions/json",
    );
    expect(parsedUrl.searchParams.get("origin")).toBe("10.7769,106.7009");
    expect(parsedUrl.searchParams.get("destination")).toBe("10.8185,106.6519");
    expect(parsedUrl.searchParams.get("mode")).toBe("truck");
    expect(parsedUrl.searchParams.get("key")).toBe("test-trackasia-key");
    expect(requestOptions.method).toBe("GET");
    expect(requestOptions.signal).toBeDefined();
  });

  it("also parses numeric distance responses from TrackAsia", async () => {
    stubTrackAsiaEnv({ TRACKASIA_API_KEY: "public_key" });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        routes: [{ distance: 12340 }],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const distance = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(distance).toBe(12.34);
  });

  it("serves repeated lookups from cache within TTL and refetches after expiration", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T03:00:00Z"));
    stubTrackAsiaEnv({ ROUTING_CACHE_TTL_MS: "60000" });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          routes: [{ legs: [{ distance: { value: 8200 } }] }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          routes: [{ legs: [{ distance: { value: 8900 } }] }],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const first = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);
    const second = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(first).toBe(8.2);
    expect(second).toBe(8.2);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60001);

    const third = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(third).toBe(8.9);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back to Haversine * 1.3 when TRACKASIA_API_KEY is missing", async () => {
    stubTrackAsiaEnv({ TRACKASIA_API_KEY: "" });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const distance = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(distance).toBeCloseTo(
      calculateHaversineDistanceKm(ORIGIN, DESTINATION) * 1.3,
      6,
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.warn).toHaveBeenCalledTimes(1);
  });

  it("falls back to Haversine * 1.3 on non-OK HTTP responses (e.g. 429)", async () => {
    stubTrackAsiaEnv({ TRACKASIA_API_KEY: "secret-key-429" });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
    });
    vi.stubGlobal("fetch", fetchMock);

    const distance = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(roundDistanceKm(distance)).toBe(
      roundDistanceKm(calculateHaversineDistanceKm(ORIGIN, DESTINATION) * 1.3),
    );
    expect(mocks.warn).toHaveBeenCalledWith(
      expect.stringContaining("falling back"),
      expect.objectContaining({ status: 429, mode: "truck" }),
    );
    expect(JSON.stringify(mocks.warn.mock.calls)).not.toContain(
      "secret-key-429",
    );
  });

  it("falls back to Haversine * 1.3 when TrackAsia returns no valid route distance", async () => {
    stubTrackAsiaEnv();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ routes: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const distance = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(distance).toBeCloseTo(
      calculateHaversineDistanceKm(ORIGIN, DESTINATION) * 1.3,
      6,
    );
    expect(mocks.warn).toHaveBeenCalledTimes(1);
  });

  it("falls back to Haversine * 1.3 and redacts API key if fetch throws", async () => {
    const secretKey = "super-secret-trackasia-key";
    stubTrackAsiaEnv({ TRACKASIA_API_KEY: secretKey });
    const fetchMock = vi
      .fn()
      .mockRejectedValue(
        new Error(
          `Request failed for https://maps.track-asia.com/route/v2/directions/json?key=${secretKey}`,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const distance = await calculateDrivingDistanceKm(ORIGIN, DESTINATION);

    expect(distance).toBeCloseTo(
      calculateHaversineDistanceKm(ORIGIN, DESTINATION) * 1.3,
      6,
    );
    expect(mocks.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(mocks.warn.mock.calls)).not.toContain(secretKey);
    expect(JSON.stringify(mocks.warn.mock.calls)).toContain("[REDACTED]");
  });
});
