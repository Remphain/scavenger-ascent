import crypto from 'node:crypto';
import type {
  AscentEcosystemState,
  EnvironmentalEvent,
  MonitoredLocation,
  WeatherSnapshot,
} from '../src/types/ascent.ts';
import { appendAscentAudit, upsertAscentAlert } from './ascentCore.ts';

function wmoLabel(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy / overcast';
  if (code === 45 || code === 48) return 'Fog / freezing fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return code >= 65 ? 'Heavy rainfall' : 'Rain';
  if (code >= 71 && code <= 77) return 'Snow / ice grains';
  if (code >= 80 && code <= 82) return code === 82 ? 'Violent rain showers' : 'Rain showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code === 95) return 'Thunderstorm';
  if (code === 96 || code === 99) return 'Severe thunderstorm with hail';
  return `WMO Code ${code}`;
}

export async function fetchWeatherForLocation(
  state: AscentEcosystemState,
  loc: MonitoredLocation
): Promise<WeatherSnapshot> {
  const now = new Date().toISOString();
  if (!state.permissions.allowWeatherPolling) {
    return {
      locationId: loc.id,
      locationLabel: loc.label,
      lat: loc.lat,
      lon: loc.lon,
      provider: 'Open-Meteo (Paused by User)',
      retrievedAt: now,
      status: 'unavailable',
      error: 'Weather monitoring polling is disabled in Settings.',
      hourly: [],
      daily: [],
      hazardsDetected: [],
    };
  }

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(loc.lat)}&longitude=${encodeURIComponent(loc.lon)}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,cloud_cover,surface_pressure,wind_speed_10m,wind_gusts_10m,weather_code,visibility,uv_index' +
    '&hourly=temperature_2m,precipitation,wind_speed_10m,uv_index&forecast_days=10' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,wind_speed_10m_max' +
    '&timezone=auto';

  const aqiUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(loc.lat)}&longitude=${encodeURIComponent(loc.lon)}` +
    '&current=us_aqi,european_aqi,pm2_5,pm10,alder_pollen,grass_pollen,ragweed_pollen';

  try {
    const [fRes, aRes] = await Promise.allSettled([
      fetch(forecastUrl, { headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' }, signal: AbortSignal.timeout(9000) }),
      fetch(aqiUrl, { headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' }, signal: AbortSignal.timeout(9000) }),
    ]);

    if (fRes.status !== 'fulfilled' || !fRes.value.ok) {
      throw new Error(fRes.status === 'fulfilled' ? `Open-Meteo HTTP ${fRes.value.status}` : String(fRes.reason));
    }

    const fj: any = await fRes.value.json();
    const aj: any = aRes.status === 'fulfilled' && aRes.value.ok ? await aRes.value.json() : null;

    const cur = fj.current || {};
    const hourlyRaw = fj.hourly || {};
    const dailyRaw = fj.daily || {};

    const hourly = Array.isArray(hourlyRaw.time)
      ? hourlyRaw.time.slice(0, 24).map((t: string, idx: number) => ({
          time: t,
          tempC: Number(hourlyRaw.temperature_2m?.[idx] ?? 0),
          precipMm: Number(hourlyRaw.precipitation?.[idx] ?? 0),
          windKmh: Number(hourlyRaw.wind_speed_10m?.[idx] ?? 0),
          uvIndex: hourlyRaw.uv_index?.[idx] != null ? Number(hourlyRaw.uv_index[idx]) : null,
        }))
      : [];

    const daily = Array.isArray(dailyRaw.time)
      ? dailyRaw.time.slice(0, 10).map((d: string, idx: number) => ({
          date: d,
          tempMaxC: Number(dailyRaw.temperature_2m_max?.[idx] ?? 0),
          tempMinC: Number(dailyRaw.temperature_2m_min?.[idx] ?? 0),
          precipSumMm: Number(dailyRaw.precipitation_sum?.[idx] ?? 0),
          windMaxKmh: Number(dailyRaw.wind_speed_10m_max?.[idx] ?? 0),
          uvMax: dailyRaw.uv_index_max?.[idx] != null ? Number(dailyRaw.uv_index_max[idx]) : null,
          sunrise: String(dailyRaw.sunrise?.[idx] || ''),
          sunset: String(dailyRaw.sunset?.[idx] || ''),
          weatherCode: Number(dailyRaw.weather_code?.[idx] ?? 0),
        }))
      : [];

    const aqiCur = aj?.current || {};
    const usAqi = aqiCur.us_aqi != null ? Number(aqiCur.us_aqi) : null;
    const hazardsDetected: string[] = [];

    const temp = Number(cur.temperature_2m ?? 0);
    const wind = Number(cur.wind_speed_10m ?? 0);
    const gusts = Number(cur.wind_gusts_10m ?? 0);
    const rain = Number(cur.precipitation ?? 0);
    const uv = cur.uv_index != null ? Number(cur.uv_index) : null;
    const wCode = Number(cur.weather_code ?? 0);

    if (wCode >= 95) hazardsDetected.push('Severe thunderstorm / hail risk');
    if (rain >= 15 || daily[0]?.precipSumMm >= 40) hazardsDetected.push('Heavy rainfall / localized flash-flood potential');
    if (wind >= 60 || gusts >= 75) hazardsDetected.push('Strong winds / gale-force gusts');
    if (temp >= 37 || (daily[0]?.tempMaxC ?? 0) >= 38) hazardsDetected.push('Extreme heat advisory threshold');
    if (temp <= -5) hazardsDetected.push('Extreme cold / frost hazard');
    if (uv != null && uv >= 8) hazardsDetected.push(`Very high UV index (${uv})`);
    if (usAqi != null && usAqi >= 151) hazardsDetected.push(`Dangerous air quality (US AQI ${usAqi})`);

    const snapshot: WeatherSnapshot = {
      locationId: loc.id,
      locationLabel: loc.label,
      lat: loc.lat,
      lon: loc.lon,
      provider: 'Open-Meteo Forecast + Air Quality (ECMWF/WMO)',
      retrievedAt: now,
      status: 'live',
      current: {
        temperatureC: temp,
        apparentTemperatureC: Number(cur.apparent_temperature ?? temp),
        humidityPct: Number(cur.relative_humidity_2m ?? 0),
        windKmh: wind,
        windGustsKmh: gusts,
        precipitationMm: rain,
        pressureHpa: Number(cur.surface_pressure ?? 1013),
        cloudCoverPct: Number(cur.cloud_cover ?? 0),
        visibilityKm: cur.visibility != null ? Number((Number(cur.visibility) / 1000).toFixed(1)) : null,
        uvIndex: uv,
        weatherCode: wCode,
        conditionLabel: wmoLabel(wCode),
      },
      airQuality: {
        usAqi,
        europeanAqi: aqiCur.european_aqi != null ? Number(aqiCur.european_aqi) : null,
        pm25: aqiCur.pm2_5 != null ? Number(aqiCur.pm2_5) : null,
        pm10: aqiCur.pm10 != null ? Number(aqiCur.pm10) : null,
        pollenAlder: aqiCur.alder_pollen != null ? Number(aqiCur.alder_pollen) : null,
        pollenGrass: aqiCur.grass_pollen != null ? Number(aqiCur.grass_pollen) : null,
        pollenRagweed: aqiCur.ragweed_pollen != null ? Number(aqiCur.ragweed_pollen) : null,
      },
      hourly,
      daily,
      hazardsDetected,
    };

    state.weatherByLocation[loc.id] = snapshot;

    // Emit unified safety alert if severe weather threshold crossed (bypasses quiet hours when critical)
    if (hazardsDetected.length > 0) {
      const isCrit = wCode >= 96 || gusts >= 85 || (usAqi != null && usAqi >= 200) || (daily[0]?.precipSumMm ?? 0) >= 60;
      upsertAscentAlert(state, {
        category: isCrit ? 'critical' : 'high',
        module: 'weather',
        dedupeKey: `weather_hazard_${loc.id}_${hazardsDetected[0]}`,
        expiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
        whatHappened: hazardsDetected.join('; '),
        whereHappened: `${loc.label} (${loc.lat.toFixed(2)}, ${loc.lon.toFixed(2)})`,
        whenHappened: now,
        source: 'Open-Meteo Meteorological & Air Quality Grid',
        reliabilityNote: 'Quantitative synoptic/mesoscale grid telemetry; cross-check national weather office CAP bulletins.',
        relevanceNote: `Affects monitored ${loc.kind.replace('_', ' ')} location "${loc.label}".`,
        knownAndUnknown: `Observed ${temp}°C, gusts ${gusts} km/h, rain ${rain} mm. Local street-level drainage unknown.`,
        expectedDuration: 'Next 6–24 hours',
        officialRecommendations: 'Follow local municipal/national meteorological safety precautions.',
      });
    }

    appendAscentAudit(state, 'weather', `Updated Open-Meteo telemetry for ${loc.label} (${temp}°C, ${hazardsDetected.length} hazard(s)).`);
    return snapshot;
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    const prev = state.weatherByLocation[loc.id];
    const failed: WeatherSnapshot = {
      locationId: loc.id,
      locationLabel: loc.label,
      lat: loc.lat,
      lon: loc.lon,
      provider: 'Open-Meteo',
      retrievedAt: now,
      status: 'unavailable',
      error: `Weather service unavailable (${errMsg}).`,
      hourly: prev?.hourly || [],
      daily: prev?.daily || [],
      hazardsDetected: [],
    };
    state.weatherByLocation[loc.id] = failed;
    appendAscentAudit(state, 'weather', `Weather adapter error for ${loc.label}: ${errMsg}`);
    return failed;
  }
}

export async function refreshEnvironmentalHazards(
  state: AscentEcosystemState
): Promise<{ events: EnvironmentalEvent[]; providerStatus: AscentEcosystemState['environmentalProvidersStatus'] }> {
  const now = new Date().toISOString();
  const events: EnvironmentalEvent[] = [];
  const providerStatus: AscentEcosystemState['environmentalProvidersStatus'] = [];

  await Promise.allSettled([
    // 1. USGS Earthquakes & Tsunami Flags
    (async () => {
      try {
        const res = await fetch(
          'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&limit=20&minmagnitude=4.2&orderby=time',
          { headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' }, signal: AbortSignal.timeout(9000) }
        );
        if (!res.ok) throw new Error(`USGS HTTP ${res.status}`);
        const json: any = await res.json();
        const feats = Array.isArray(json?.features) ? json.features : [];
        for (const f of feats) {
          const p = f.properties || {};
          const coords = f.geometry?.coordinates || [];
          const mag = Number(p.mag ?? 0);
          const isTsunami = Number(p.tsunami || 0) === 1;
          const sev: EnvironmentalEvent['severity'] =
            isTsunami || mag >= 6.5 ? 'critical' : mag >= 5.5 ? 'high' : mag >= 4.8 ? 'moderate' : 'low';
          const ev: EnvironmentalEvent = {
            id: `usgs_${f.id || Math.random().toString(36).slice(2, 8)}`,
            kind: isTsunami ? 'tsunami' : 'earthquake',
            title: String(p.title || `M${mag} Earthquake`),
            location: String(p.place || 'Unspecified seismic zone'),
            lat: typeof coords[1] === 'number' ? coords[1] : null,
            lon: typeof coords[0] === 'number' ? coords[0] : null,
            occurredAt: p.time ? new Date(p.time).toISOString() : now,
            severity: sev,
            magnitudeOrMetric: `M${mag.toFixed(1)}${isTsunami ? ' · TSUNAMI WATCH' : ''}`,
            provider: 'USGS Earthquake Hazards Program',
            url: String(p.url || 'https://earthquake.usgs.gov/'),
            officialReference: `USGS Event ${f.id || ''}`,
          };
          events.push(ev);

          if (sev === 'critical' || sev === 'high') {
            upsertAscentAlert(state, {
              category: sev === 'critical' ? 'critical' : 'high',
              module: 'environmental',
              dedupeKey: `env_${ev.id}`,
              expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
              whatHappened: `${ev.title} (${ev.magnitudeOrMetric})`,
              whereHappened: ev.location,
              whenHappened: ev.occurredAt,
              source: ev.provider,
              reliabilityNote: 'Official U.S. Geological Survey seismic telemetry; preliminary magnitudes may revise.',
              relevanceNote: 'Significant global seismic / tsunami watch event.',
              knownAndUnknown: 'Epicenter & preliminary magnitude known; local structural damage reports unconfirmed.',
              expectedDuration: 'Aftershock monitoring 24–72 hours',
              officialRecommendations: isTsunami
                ? 'Follow official tsunami evacuation orders and coastal bulletins immediately.'
                : 'Review official USGS ShakeMap and civil defense bulletins.',
            });
          }
        }
        providerStatus.push({ provider: 'USGS Earthquake GeoJSON', status: 'live', checkedAt: now });
      } catch (err: any) {
        providerStatus.push({
          provider: 'USGS Earthquake GeoJSON',
          status: 'unavailable',
          error: err?.message || String(err),
          checkedAt: now,
        });
      }
    })(),

    // 2. NASA EONET Open Natural Events (Wildfires, Volcanoes, Severe Storms, Floods, Landslides)
    (async () => {
      try {
        const res = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?limit=20&status=open', {
          headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' },
          signal: AbortSignal.timeout(9000),
        });
        if (!res.ok) throw new Error(`NASA EONET HTTP ${res.status}`);
        const json: any = await res.json();
        const items = Array.isArray(json?.events) ? json.events : [];
        for (const it of items) {
          const catTitle = String(it.categories?.[0]?.title || '').toLowerCase();
          const kind: EnvironmentalEvent['kind'] = catTitle.includes('wildfire')
            ? 'wildfire'
            : catTitle.includes('volcan')
            ? 'volcano'
            : catTitle.includes('storm')
            ? 'storm'
            : catTitle.includes('flood')
            ? 'flood'
            : catTitle.includes('landslide')
            ? 'landslide'
            : 'other';
          const geom = Array.isArray(it.geometry) && it.geometry.length ? it.geometry[it.geometry.length - 1] : null;
          const coords = Array.isArray(geom?.coordinates) && typeof geom.coordinates[0] === 'number' ? geom.coordinates : null;
          events.push({
            id: `eonet_${it.id || Math.random().toString(36).slice(2, 8)}`,
            kind,
            title: String(it.title || 'NASA EONET Event'),
            location: coords ? `${coords[1].toFixed(2)}, ${coords[0].toFixed(2)}` : 'Global / Region listed in report',
            lat: coords ? coords[1] : null,
            lon: coords ? coords[0] : null,
            occurredAt: String(geom?.date || now),
            severity: kind === 'volcano' || kind === 'storm' ? 'high' : 'moderate',
            magnitudeOrMetric: catTitle || 'NASA EONET',
            provider: 'NASA Earth Observatory Natural Event Tracker (EONET)',
            url: String(it.sources?.[0]?.url || it.link || 'https://eonet.gsfc.nasa.gov/'),
            officialReference: String(it.id || 'EONET'),
          });
        }
        providerStatus.push({ provider: 'NASA EONET v3', status: 'live', checkedAt: now });
      } catch (err: any) {
        providerStatus.push({
          provider: 'NASA EONET v3',
          status: 'unavailable',
          error: err?.message || String(err),
          checkedAt: now,
        });
      }
    })(),

    // 3. GDACS Global Disaster Alerts RSS (graceful best-effort)
    (async () => {
      try {
        const res = await fetch('https://www.gdacs.org/xml/rss.xml', {
          headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' },
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) throw new Error(`GDACS HTTP ${res.status}`);
        const xml = await res.text();
        const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
        for (const item of items.slice(0, 8)) {
          const title = ((item.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
          const rawLink = ((item.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
          const link = rawLink.replace(/&amp;/g, '&');
          const guid = ((item.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
          const pubDate = ((item.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '').trim();
          const latMatch = item.match(/<geo:lat>([^<]+)<\/geo:lat>/i);
          const lonMatch = item.match(/<geo:long>([^<]+)<\/geo:long>/i);
          if (!title) continue;
          const isRed = /red/i.test(title);
          const isOrange = /orange/i.test(title);
          const rawIdentity = `${guid || link}|${title}|${pubDate}|${latMatch?.[1] || ''}|${lonMatch?.[1] || ''}`;
          const gdacsHash = crypto.createHash('sha256').update(rawIdentity).digest('hex').slice(0, 16);
          events.push({
            id: `gdacs_${gdacsHash}`,
            kind: /cyclone|tropical/i.test(title) ? 'storm' : /flood/i.test(title) ? 'flood' : /volcan/i.test(title) ? 'volcano' : /earthquake/i.test(title) ? 'earthquake' : 'other',
            title,
            location: latMatch && lonMatch ? `${Number(latMatch[1]).toFixed(2)}, ${Number(lonMatch[1]).toFixed(2)}` : 'Global GDACS Alert',
            lat: latMatch ? Number(latMatch[1]) : null,
            lon: lonMatch ? Number(lonMatch[1]) : null,
            occurredAt: pubDate && Number.isFinite(Date.parse(pubDate)) ? new Date(pubDate).toISOString() : now,
            severity: isRed ? 'critical' : isOrange ? 'high' : 'moderate',
            magnitudeOrMetric: isRed ? 'RED ALERT' : isOrange ? 'ORANGE ALERT' : 'GREEN',
            provider: 'GDACS (UN / European Commission)',
            url: link || 'https://www.gdacs.org/',
            officialReference: 'GDACS RSS',
          });
        }
        providerStatus.push({ provider: 'GDACS (UN/EC)', status: 'live', checkedAt: now });
      } catch (err: any) {
        providerStatus.push({
          provider: 'GDACS (UN/EC)',
          status: 'unavailable',
          error: err?.message || String(err),
          checkedAt: now,
        });
      }
    })(),
  ]);

  if (events.length > 0) {
    const seenIds = new Set<string>();
    const uniqueEvents: EnvironmentalEvent[] = [];
    for (const ev of events.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))) {
      let evId = ev.id;
      if (seenIds.has(evId)) {
        const suffix = crypto.createHash('sha256').update(`${ev.url}|${ev.title}|${ev.occurredAt}|${uniqueEvents.length}`).digest('hex').slice(0, 8);
        evId = `${evId}_${suffix}`;
      }
      seenIds.add(evId);
      uniqueEvents.push(evId === ev.id ? ev : { ...ev, id: evId });
    }
    state.environmentalEvents = uniqueEvents.slice(0, 60);
  }
  state.environmentalProvidersStatus = providerStatus;
  appendAscentAudit(
    state,
    'environmental',
    `Environmental sweep retrieved ${events.length} event(s) (${providerStatus.filter((p) => p.status === 'live').length}/${providerStatus.length} providers live).`
  );
  return { events: state.environmentalEvents, providerStatus };
}

export async function geocodeGlobalPlace(query: string): Promise<Array<{
  label: string;
  lat: number;
  lon: number;
  country: string;
  admin1?: string;
}>> {
  const clean = query.trim();
  if (!clean) return [];
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=5&language=en&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      throw new Error(`Open-Meteo Geocoding HTTP ${res.status}`);
    }
    const json: any = await res.json();
    const results = Array.isArray(json?.results) ? json.results : [];
    return results.map((r: any) => ({
      label: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
      lat: Number(r.latitude),
      lon: Number(r.longitude),
      country: String(r.country || 'Unknown'),
      admin1: r.admin1 ? String(r.admin1) : undefined,
    }));
  } catch {
    return [];
  }
}

