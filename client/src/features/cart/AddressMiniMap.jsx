import { useEffect, useState } from 'react';

const DEFAULT_COORDS = {
  lat: 21.028511,
  lng: 105.854167,
  label: 'Hà Nội, Việt Nam',
};

async function geocodeCandidates(queries, signal) {
  for (const q of queries) {
    if (!q || q.trim().length < 3) continue;
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=vn&accept-language=vi&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) continue;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return {
        lat: Number(data[0].lat),
        lng: Number(data[0].lon),
        label: data[0].display_name,
      };
    }
  }
  return null;
}

export function parseVietnameseNominatimAddress(data) {
  const a = data?.address || {};
  const orderedAdmin = [
    a.suburb,
    a.village,
    a.town,
    a.quarter,
    a.city_district,
    a.county,
    a.district,
    a.neighbourhood,
  ].filter(Boolean);

  let province = '';
  let district = '';
  if (a.state && a.city && a.state !== a.city) {
    province = a.state;
    district = a.city;
  } else {
    province = a.city || a.state || a.province || '';
  }

  const ward =
    orderedAdmin.find((v) => /^(Phường|Xã|Thị trấn)\b/i.test(v)) ||
    a.suburb ||
    a.village ||
    a.town ||
    '';

  if (!district) {
    district =
      orderedAdmin.find(
        (v) => v !== province && v !== ward && /^(Quận|Huyện|Thị xã)\b/i.test(v)
      ) ||
      [a.city_district, a.county].find((v) => v && v !== province && v !== ward) ||
      '';
  }

  const streetAddress =
    [a.house_number, a.road].filter(Boolean).join(' ') ||
    [a.hamlet, a.residential, a.neighbourhood].find(
      (v) => v && v !== ward && v !== district && v !== province
    ) ||
    '';

  return {
    province,
    district,
    ward,
    streetAddress,
    label: data?.display_name || '',
  };
}

export async function reverseGeocodeCoords(lat, lng) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=vi`
  );
  if (!res.ok) throw new Error('Không thể tra cứu địa chỉ từ tọa độ.');
  const data = await res.json();
  const parsed = parseVietnameseNominatimAddress(data);
  return {
    ...parsed,
    label: parsed.label || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
  };
}

export async function geocodeAddressText(query) {
  return geocodeCandidates([query]);
}

export function AddressMiniMap({
  queries = [],
  externalCoords = null,
  onLocateClick,
  onCoordsChange,
  locating = false,
}) {
  const [coords, setCoords] = useState(DEFAULT_COORDS);
  const [searching, setSearching] = useState(false);

  const queryKey = queries.filter(Boolean).join('|');

  useEffect(() => {
    if (externalCoords) {
      setCoords(externalCoords);
      onCoordsChange?.({ lat: Number(externalCoords.lat), lng: Number(externalCoords.lng) });
    }
  }, [externalCoords, onCoordsChange]);

  useEffect(() => {
    if (externalCoords) return undefined;
    const validQueries = queries.map((q) => (q || '').trim()).filter((q) => q.length >= 3);
    if (validQueries.length === 0) {
      setCoords(DEFAULT_COORDS);
      onCoordsChange?.(null);
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const hit = await geocodeCandidates(validQueries, controller.signal);
        if (hit && !controller.signal.aborted) {
          setCoords(hit);
          onCoordsChange?.({ lat: Number(hit.lat), lng: Number(hit.lng) });
        }
      } catch {
        // Ignore abort / transient geocode errors
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 650);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [queryKey, externalCoords, onCoordsChange]);

  const delta = 0.0065;
  const bbox = `${coords.lng - delta},${coords.lat - delta},${coords.lng + delta},${coords.lat + delta}`;
  const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${coords.lat},${coords.lng}`;
  const fullMapUrl = `https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lng}#map=16/${coords.lat}/${coords.lng}`;

  return (
    <div className="flex flex-col rounded-md border border-outline-variant bg-surface-container-low overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-outline-variant bg-surface-container-lowest">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">location_on</span>
          <span className="font-title text-label-lg text-on-surface">Bản đồ vị trí giao hàng</span>
          {searching && (
            <span className="text-label-sm text-primary ml-1">Đang định vị...</span>
          )}
        </div>
        {onLocateClick && (
          <button
            type="button"
            onClick={onLocateClick}
            disabled={locating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary text-on-primary hover:bg-on-primary-container transition-colors font-label text-label-md cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">my_location</span>
            <span>{locating ? 'Đang định vị...' : 'Lấy vị trí hiện tại'}</span>
          </button>
        )}
      </div>

      <div className="relative w-full h-60 bg-surface-container border-b border-outline-variant">
        <iframe
          title="Bản đồ vị trí giao hàng"
          src={embedUrl}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>

      <div className="flex items-center justify-between gap-3 px-3.5 py-2 text-body-sm">
        <span className="text-on-surface-variant truncate" title={coords.label}>
          {coords.label}
        </span>
        <a
          href={fullMapUrl}
          target="_blank"
          rel="noreferrer"
          className="font-label text-label-sm text-primary hover:underline shrink-0"
        >
          Mở lớn ↗
        </a>
      </div>
    </div>
  );
}
