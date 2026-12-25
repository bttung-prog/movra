import { useEffect, useId, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Loader2, MapPin, Search } from "lucide-react";

import Button from "@/components/common/Button";
import { cn } from "@/lib/utils";

const DEFAULT_CENTER = { latitude: 10.7769, longitude: 106.7009 }; // Ho Chi Minh City
const VIETNAM_BBOX = "102.14,8.18,109.46,23.39";

const createPinIcon = () =>
  L.divIcon({
    className: "movra-map-pin",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:#0284c7;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.28);color:#ffffff;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10" r="3"/><path d="M12 2a8 8 0 0 0-8 8c0 5.4 7.05 11.5 7.35 11.76a1 1 0 0 0 1.3 0C12.95 21.5 20 15.4 20 10a8 8 0 0 0-8-8Z"/></svg>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

const roundCoord = (value) => Number(Number(value).toFixed(6));

const isValidCoord = (lat, lng) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -90 &&
  lat <= 90 &&
  lng >= -180 &&
  lng <= 180;

const stripLeadingHouseNumber = (query) =>
  query
    .replace(
      /^(?:số\s+|hẻm\s+|ngõ\s+|ngách\s+|kiệt\s+)?\d+[a-zA-Z0-9/-]*\s*,?\s*/i,
      "",
    )
    .trim();

const normalizePhotonFeature = (feature, index) => {
  const coords = feature?.geometry?.coordinates;
  const props = feature?.properties || {};
  if (!Array.isArray(coords) || coords.length < 2) {
    return null;
  }

  const lat = roundCoord(coords[1]);
  const lon = roundCoord(coords[0]);
  if (!isValidCoord(lat, lon)) {
    return null;
  }

  const streetPart = [props.housenumber, props.street]
    .filter(Boolean)
    .join(" ");
  const placeName = props.name && props.name !== props.street ? props.name : "";
  const detail = [placeName, streetPart].filter(Boolean).join(", ");
  const ward = props.locality || props.suburb || "";
  const district = props.district || props.county || "";
  const province = props.city || props.state || "";

  const displayName = [detail, ward, district, province]
    .filter(Boolean)
    .join(", ");
  if (!displayName) {
    return null;
  }

  return {
    id: `photon-${props.osm_type || "n"}-${props.osm_id || index}-${lat}-${lon}`,
    lat,
    lon,
    displayName,
    province,
    district,
    ward,
    detail: detail || props.name || "",
    postalCode: props.postcode || "",
  };
};

const normalizeNominatimItem = (item) => {
  const lat = roundCoord(item?.lat);
  const lon = roundCoord(item?.lon);
  if (!isValidCoord(lat, lon)) {
    return null;
  }

  const addr = item.address || {};
  const province = addr.city || addr.state || addr.province || "";
  const district =
    addr.city_district || addr.county || addr.district || addr.town || "";
  const ward = addr.suburb || addr.quarter || addr.village || addr.hamlet || "";
  const detail = [addr.house_number, addr.road].filter(Boolean).join(" ");

  return {
    id: `nom-${item.place_id || `${lat}-${lon}`}`,
    lat,
    lon,
    displayName: item.display_name || "",
    province,
    district,
    ward,
    detail,
    postalCode: addr.postcode || "",
  };
};

const searchPhoton = async (query, signal) => {
  const params = new URLSearchParams({
    q: query,
    limit: "6",
    bbox: VIETNAM_BBOX,
  });

  const response = await fetch(
    `https://photon.komoot.io/api/?${params.toString()}`,
    {
      signal,
      headers: { Accept: "application/json" },
    },
  );

  if (!response.ok) {
    throw new Error("Photon search failed");
  }

  const data = await response.json();
  const features = Array.isArray(data?.features) ? data.features : [];
  const seen = new Set();

  return features
    .map(normalizePhotonFeature)
    .filter((item) => {
      if (!item) {
        return false;
      }
      const key = `${item.displayName.toLowerCase()}|${item.lat.toFixed(4)}|${item.lon.toFixed(4)}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .slice(0, 5);
};

const searchNominatim = async (query, signal) => {
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    addressdetails: "1",
    countrycodes: "vn",
    limit: "5",
    "accept-language": "vi",
  });

  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    {
      signal,
      headers: { Accept: "application/json" },
    },
  );

  if (!response.ok) {
    throw new Error("Nominatim search failed");
  }

  const results = await response.json();
  return (Array.isArray(results) ? results : [])
    .map(normalizeNominatimItem)
    .filter(Boolean);
};

const reverseGeocodeNominatim = async (lat, lon, signal) => {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    format: "jsonv2",
    addressdetails: "1",
    "accept-language": "vi",
  });

  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?${params.toString()}`,
    {
      signal,
      headers: { Accept: "application/json" },
    },
  );

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  return normalizeNominatimItem({ ...data, lat, lon });
};

export default function LocationMapPicker({
  latitude,
  longitude,
  onChange,
  onSelectPlace,
  label = "Chọn vị trí trên bản đồ",
  searchValue,
  onSearchChange,
  searchPlaceholder = "Tìm tên đường, phường, quận để định vị nhanh...",
  searchFieldError,
  error,
  heightClass = "h-60",
  className,
}) {
  const searchInputId = useId();

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const onSearchChangeRef = useRef(onSearchChange);
  const searchValueRef = useRef(searchValue);
  const reverseAbortRef = useRef(null);

  const isControlledSearch = typeof onSearchChange === "function";
  const [internalSearchQuery, setInternalSearchQuery] = useState("");
  const [activeSearchQuery, setActiveSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  const displayedSearchValue = isControlledSearch
    ? (searchValue ?? "")
    : internalSearchQuery;

  useEffect(() => {
    onChangeRef.current = onChange;
    onSelectPlaceRef.current = onSelectPlace;
    onSearchChangeRef.current = onSearchChange;
    searchValueRef.current = searchValue;
  }, [onChange, onSearchChange, onSelectPlace, searchValue]);

  const parsedLat =
    latitude !== "" && latitude !== null && latitude !== undefined
      ? Number(latitude)
      : NaN;
  const parsedLng =
    longitude !== "" && longitude !== null && longitude !== undefined
      ? Number(longitude)
      : NaN;
  const hasCoordinates = isValidCoord(parsedLat, parsedLng);

  const triggerReverseFillIfEmpty = async (nextLat, nextLng) => {
    const controlled = typeof onSearchChangeRef.current === "function";
    const hasExistingAddress = Boolean(searchValueRef.current?.trim());
    const hasPlaceCallback = typeof onSelectPlaceRef.current === "function";

    // Only fill empty address fields so user-typed text is never overwritten
    if (
      (controlled && hasExistingAddress) ||
      (!controlled && !hasPlaceCallback)
    ) {
      return;
    }

    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;

    try {
      const place = await reverseGeocodeNominatim(
        nextLat,
        nextLng,
        controller.signal,
      );
      if (!place || controller.signal.aborted) {
        return;
      }

      if (controlled && !searchValueRef.current?.trim() && place.displayName) {
        onSearchChangeRef.current(place.displayName);
      }

      if (hasPlaceCallback) {
        onSelectPlaceRef.current({
          displayName: place.displayName,
          province: place.province,
          district: place.district,
          ward: place.ward,
          detail: place.detail,
          postalCode: place.postalCode,
          latitude: nextLat,
          longitude: nextLng,
        });
      }
    } catch {
      // Non-critical reverse lookup failure; coordinates are already saved
    }
  };

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) {
      return undefined;
    }

    const initialLat = hasCoordinates ? parsedLat : DEFAULT_CENTER.latitude;
    const initialLng = hasCoordinates ? parsedLng : DEFAULT_CENTER.longitude;

    const map = L.map(container, {
      center: [initialLat, initialLng],
      zoom: hasCoordinates ? 15 : 12,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const placeMarker = (lat, lng) => {
      if (!markerRef.current) {
        const marker = L.marker([lat, lng], {
          draggable: true,
          icon: createPinIcon(),
        }).addTo(map);

        marker.on("dragend", () => {
          const pos = marker.getLatLng();
          const nextLat = roundCoord(pos.lat);
          const nextLng = roundCoord(pos.lng);
          onChangeRef.current?.({
            latitude: nextLat,
            longitude: nextLng,
          });
          triggerReverseFillIfEmpty(nextLat, nextLng);
        });

        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng([lat, lng]);
      }
    };

    if (hasCoordinates) {
      placeMarker(initialLat, initialLng);
    }

    map.on("click", (event) => {
      const nextLat = roundCoord(event.latlng.lat);
      const nextLng = roundCoord(event.latlng.lng);
      placeMarker(nextLat, nextLng);
      onChangeRef.current?.({
        latitude: nextLat,
        longitude: nextLng,
      });
      triggerReverseFillIfEmpty(nextLat, nextLng);
    });

    mapInstanceRef.current = map;

    // Ensure tiles size correctly when mounted inside modals or wizard steps
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      clearTimeout(resizeTimer);
      reverseAbortRef.current?.abort();
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep map view & marker synced when parent updates lat/lng
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !hasCoordinates) {
      return;
    }

    if (!markerRef.current) {
      const marker = L.marker([parsedLat, parsedLng], {
        draggable: true,
        icon: createPinIcon(),
      }).addTo(map);

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        const nextLat = roundCoord(pos.lat);
        const nextLng = roundCoord(pos.lng);
        onChangeRef.current?.({
          latitude: nextLat,
          longitude: nextLng,
        });
        triggerReverseFillIfEmpty(nextLat, nextLng);
      });

      markerRef.current = marker;
    } else {
      const current = markerRef.current.getLatLng();
      if (
        Math.abs(current.lat - parsedLat) > 0.000001 ||
        Math.abs(current.lng - parsedLng) > 0.000001
      ) {
        markerRef.current.setLatLng([parsedLat, parsedLng]);
      }
    }

    const currentCenter = map.getCenter();
    if (
      Math.abs(currentCenter.lat - parsedLat) > 0.0005 ||
      Math.abs(currentCenter.lng - parsedLng) > 0.0005
    ) {
      map.setView([parsedLat, parsedLng], Math.max(map.getZoom(), 15));
    }
  }, [hasCoordinates, parsedLat, parsedLng]);

  // Debounced Photon autocomplete with house-number strip + Nominatim fallback
  useEffect(() => {
    const trimmed = activeSearchQuery.trim();
    if (trimmed.length < 3) {
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError("");

      const stripped = stripLeadingHouseNumber(trimmed);
      const hasStrippedVariant =
        stripped.length >= 3 &&
        stripped.toLowerCase() !== trimmed.toLowerCase();

      try {
        let results = [];

        try {
          results = await searchPhoton(trimmed, controller.signal);
          if (results.length === 0 && hasStrippedVariant) {
            results = await searchPhoton(stripped, controller.signal);
          }
        } catch (photonErr) {
          if (photonErr.name === "AbortError") {
            throw photonErr;
          }
        }

        if (results.length === 0) {
          results = await searchNominatim(trimmed, controller.signal);
          if (results.length === 0 && hasStrippedVariant) {
            results = await searchNominatim(stripped, controller.signal);
          }
        }

        setSearchResults(results);
      } catch (err) {
        if (err.name !== "AbortError") {
          setSearchError(
            "Không thể tìm kiếm tự động. Bạn có thể chấm trực tiếp trên bản đồ.",
          );
          setSearchResults([]);
        }
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeSearchQuery]);

  const handleSelectResult = (item) => {
    onChange?.({ latitude: item.lat, longitude: item.lon });

    if (isControlledSearch) {
      onSearchChange(item.displayName);
    } else {
      setInternalSearchQuery("");
    }

    if (onSelectPlace) {
      onSelectPlace({
        displayName: item.displayName,
        province: item.province,
        district: item.district,
        ward: item.ward,
        detail: item.detail,
        postalCode: item.postalCode,
        latitude: item.lat,
        longitude: item.lon,
      });
    }

    setSearchResults([]);
    setActiveSearchQuery("");
  };

  const handleUseBrowserGps = () => {
    if (!navigator.geolocation) {
      setGeoError("Trình duyệt không hỗ trợ định vị GPS.");
      return;
    }

    setIsLocating(true);
    setGeoError("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = roundCoord(position.coords.latitude);
        const nextLng = roundCoord(position.coords.longitude);
        onChange?.({
          latitude: nextLat,
          longitude: nextLng,
        });
        triggerReverseFillIfEmpty(nextLat, nextLng);
        setIsLocating(false);
      },
      () => {
        setGeoError(
          "Không lấy được vị trí hiện tại. Vui lòng cấp quyền định vị hoặc chấm trên bản đồ.",
        );
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={searchInputId}
          className="text-sm font-medium text-slate-700"
        >
          {label}
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          isLoading={isLocating}
          onClick={handleUseBrowserGps}
        >
          <Crosshair className="h-4 w-4" aria-hidden="true" />
          Lấy vị trí hiện tại
        </Button>
      </div>

      {/* Address Autocomplete Search */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          id={searchInputId}
          type="text"
          value={displayedSearchValue}
          aria-invalid={searchFieldError ? "true" : undefined}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setSearchResults([]);
            }
          }}
          onChange={(event) => {
            const nextValue = event.target.value;
            if (isControlledSearch) {
              onSearchChange(nextValue);
            } else {
              setInternalSearchQuery(nextValue);
            }
            setActiveSearchQuery(nextValue);
            if (nextValue.trim().length < 3) {
              setSearchResults([]);
              setSearchError("");
              setIsSearching(false);
            }
          }}
          placeholder={searchPlaceholder}
          className={cn(
            "h-11 w-full rounded-lg border bg-white pr-10 pl-10 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:ring-4 focus:outline-none",
            searchFieldError
              ? "border-danger focus:border-danger focus:ring-red-100"
              : "border-slate-300 hover:border-slate-400 focus:border-brand-600 focus:ring-brand-100",
          )}
        />
        {isSearching && (
          <Loader2
            className="absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 animate-spin text-brand-600"
            aria-hidden="true"
          />
        )}

        {searchResults.length > 0 && (
          <ul
            role="listbox"
            aria-label="Kết quả tìm kiếm địa chỉ"
            className="absolute right-0 left-0 z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-border-subtle bg-surface py-1 shadow-lg"
          >
            {searchResults.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleSelectResult(item)}
                  className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-sm text-ink-primary transition-colors hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none"
                >
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                    aria-hidden="true"
                  />
                  <span className="line-clamp-2">{item.displayName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {searchFieldError && (
        <p className="text-xs font-medium text-danger">{searchFieldError}</p>
      )}
      {searchError && <p className="text-xs text-amber-700">{searchError}</p>}
      {geoError && <p className="text-xs text-danger">{geoError}</p>}

      {/* Map Canvas */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-100">
        <div
          ref={mapContainerRef}
          className={cn("w-full", heightClass)}
          aria-label="Bản đồ chọn vị trí"
        />
      </div>
      <p className="text-xs text-ink-muted">
        Gõ tên đường/địa điểm để chọn gợi ý, hoặc nhấp lên bản đồ và kéo ghim
        xanh để chỉnh chính xác vị trí.
      </p>

      {error && <p className="text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
