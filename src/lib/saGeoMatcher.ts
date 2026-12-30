import {
  SA_LOCAL_HUBS,
  type SaHubKind,
  type SaLocalHub,
  type SaProvince,
} from '../data/saLocalHubs.ts';
import type { WeatherSnapshot } from '../types/ascent.ts';

const SA_HUB_STORAGE_KEY = 'scav_sa_local_hub_v1';

export interface SaRankedHub {
  hub: SaLocalHub;
  distKm: number;
}

export interface SaGeoMatch {
  lat: number;
  lon: number;
  insideSouthAfrica: boolean;
  nearestHub: SaLocalHub;
  nearestHubDistKm: number;
  nearestCity: SaLocalHub;
  nearestCityDistKm: number;
  nearestTownship: SaLocalHub;
  nearestTownshipDistKm: number;
  nearbyHubs: SaRankedHub[];
}

export interface SaLastGpsRecord {
  lat: number;
  lon: number;
  accuracyMeters?: number;
  insideSouthAfrica: boolean;
  detectedAt: string;
  nearestHubId: string;
  nearestCityId: string;
  nearestTownshipId: string;
}

export interface PersistedSaHubState {
  hubId: string;
  lastGps?: SaLastGpsRecord;
}

export interface DetectSaLocationResult {
  lat: number;
  lon: number;
  accuracyMeters?: number;
  match: SaGeoMatch;
}

const DEFAULT_HUB_ID = SA_LOCAL_HUBS[0]?.id || 'za_jhb_city';

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function getSaHubById(id?: string | null): SaLocalHub {
  if (id) {
    const found = SA_LOCAL_HUBS.find((h) => h.id === id);
    if (found) return found;
  }
  return SA_LOCAL_HUBS[0];
}

export function isWithinSouthAfrica(lat: number, lon: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  const inBox = lat >= -35.2 && lat <= -22.0 && lon >= 16.2 && lon <= 33.2;
  if (!inBox) return false;
  let minKm = Infinity;
  for (const hub of SA_LOCAL_HUBS) {
    const d = haversineKm(lat, lon, hub.lat, hub.lon);
    if (d < minKm) minKm = d;
  }
  return minKm <= 250;
}

export function matchSaCoordinates(lat: number, lon: number): SaGeoMatch {
  const ranked: SaRankedHub[] = SA_LOCAL_HUBS.map((hub) => ({
    hub,
    distKm: haversineKm(lat, lon, hub.lat, hub.lon),
  })).sort((a, b) => a.distKm - b.distKm);

  const nearest = ranked[0];
  const nearestCity = ranked.find((r) => r.hub.kind === 'city') || nearest;
  const nearestTownship = ranked.find((r) => r.hub.kind === 'township') || nearest;

  return {
    lat,
    lon,
    insideSouthAfrica: isWithinSouthAfrica(lat, lon),
    nearestHub: nearest.hub,
    nearestHubDistKm: nearest.distKm,
    nearestCity: nearestCity.hub,
    nearestCityDistKm: nearestCity.distKm,
    nearestTownship: nearestTownship.hub,
    nearestTownshipDistKm: nearestTownship.distKm,
    nearbyHubs: ranked.slice(0, 6),
  };
}

export function detectDeviceSaLocation(timeoutMs = 10000): Promise<DetectSaLocationResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Device geolocation is not available in this browser or container.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        const accuracyMeters = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : undefined;
        const match = matchSaCoordinates(lat, lon);
        resolve({ lat, lon, accuracyMeters, match });
      },
      (geoErr) => {
        if (geoErr.code === 1) {
          reject(new Error('Location permission was declined. Pick a city or township manually below.'));
        } else if (geoErr.code === 2) {
          reject(new Error('Location signal is unavailable right now. Select a South African hub manually.'));
        } else if (geoErr.code === 3) {
          reject(new Error('Location lookup timed out. Check GPS/network or select a hub manually.'));
        } else {
          reject(new Error(geoErr.message || 'Could not determine device coordinates.'));
        }
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 120_000 }
    );
  });
}

export function searchSaHubs(filters?: {
  query?: string;
  province?: SaProvince | 'All';
  kind?: SaHubKind | 'all';
}): SaLocalHub[] {
  const q = (filters?.query || '').trim().toLowerCase();
  const province = filters?.province && filters.province !== 'All' ? filters.province : null;
  const kind = filters?.kind && filters.kind !== 'all' ? filters.kind : null;

  return SA_LOCAL_HUBS.filter((hub) => {
    if (province && hub.province !== province) return false;
    if (kind && hub.kind !== kind) return false;
    if (!q) return true;
    const haystack = [
      hub.name,
      hub.province,
      hub.municipality,
      hub.corridor,
      ...hub.briefingFocus,
      ...hub.thrivingBusinesses.flatMap((b) => [b.sector, b.examples, b.whyItThrives]),
      ...hub.growthOpportunities.flatMap((g) => [g.title, g.demandDriver, g.entryPath]),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function loadSelectedSaHubState(): PersistedSaHubState {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { hubId: DEFAULT_HUB_ID };
  }
  try {
    const raw = localStorage.getItem(SA_HUB_STORAGE_KEY);
    if (!raw) return { hubId: DEFAULT_HUB_ID };
    const parsed = JSON.parse(raw) as Partial<PersistedSaHubState>;
    const validHub = SA_LOCAL_HUBS.some((h) => h.id === parsed.hubId) ? (parsed.hubId as string) : DEFAULT_HUB_ID;
    return {
      hubId: validHub,
      lastGps: parsed.lastGps,
    };
  } catch {
    return { hubId: DEFAULT_HUB_ID };
  }
}

export function saveSelectedSaHubState(next: PersistedSaHubState): PersistedSaHubState {
  const validHub = SA_LOCAL_HUBS.some((h) => h.id === next.hubId) ? next.hubId : DEFAULT_HUB_ID;
  const normalized: PersistedSaHubState = {
    hubId: validHub,
    lastGps: next.lastGps,
  };
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(SA_HUB_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent('scav-sa-hub-updated', { detail: normalized }));
    } catch {
      // Ignore storage quota errors silently
    }
  }
  return normalized;
}

export function buildSaLocalBriefingText(
  hub: SaLocalHub,
  weatherSnap?: WeatherSnapshot | null,
  geoMatch?: SaGeoMatch | null
): string {
  const lines: string[] = [];
  lines.push(`SOUTH AFRICA LOCAL BRIEFING — ${hub.name.toUpperCase()} (${hub.kind === 'township' ? 'Township' : 'City'})`);
  lines.push(`Province: ${hub.province} · Municipality: ${hub.municipality}`);
  lines.push(`Economic Corridor: ${hub.corridor}`);
  lines.push(`Coordinates: ${hub.lat.toFixed(4)}, ${hub.lon.toFixed(4)}`);

  if (geoMatch) {
    lines.push(
      geoMatch.insideSouthAfrica
        ? `Geolocation Match (in South Africa): Nearest City ${geoMatch.nearestCity.name} (${geoMatch.nearestCityDistKm} km) · Nearest Township ${geoMatch.nearestTownship.name} (${geoMatch.nearestTownshipDistKm} km)`
        : `Geolocation Outside SA (${geoMatch.lat.toFixed(2)}, ${geoMatch.lon.toFixed(2)}): Nearest SA references are ${geoMatch.nearestCity.name} (${geoMatch.nearestCityDistKm} km) and ${geoMatch.nearestTownship.name} (${geoMatch.nearestTownshipDistKm} km).`
    );
  }

  if (weatherSnap?.current) {
    lines.push(
      `Synced Weather (${weatherSnap.locationLabel}): ${weatherSnap.current.temperatureC}°C (feels like ${weatherSnap.current.apparentTemperatureC}°C), ${weatherSnap.current.conditionLabel}, wind ${weatherSnap.current.windKmh} km/h, rain ${weatherSnap.current.precipitationMm} mm`
    );
  }

  lines.push('');
  lines.push('DAILY LOCAL & CORRIDOR FOCUS');
  hub.briefingFocus.forEach((item, i) => lines.push(`${i + 1}. ${item}`));

  lines.push('');
  lines.push('THRIVING BUSINESSES');
  hub.thrivingBusinesses.forEach((b, i) =>
    lines.push(`${i + 1}. ${b.sector}: ${b.examples} — Why it thrives: ${b.whyItThrives}`)
  );

  lines.push('');
  lines.push('OPPORTUNITIES FOR GROWTH');
  hub.growthOpportunities.forEach((g, i) =>
    lines.push(`${i + 1}. ${g.title} — Demand driver: ${g.demandDriver} | Practical entry: ${g.entryPath}`)
  );

  lines.push('');
  lines.push(
    'Note: Economic and opportunity profiles above are structured local market baselines. Confirm municipal permits, zoning, Eskom/utility schedules, and neighbourhood footfall directly on the ground.'
  );

  return lines.join('\n');
}
