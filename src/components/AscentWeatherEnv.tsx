import React, { useState } from 'react';
import {
  CloudRain,
  Compass,
  ExternalLink,
  Flame,
  MapPin,
  Plus,
  RefreshCw,
  Trash2,
  Waves,
  Wind,
} from 'lucide-react';
import type { AscentEcosystemState, AscentSectionKey, EnvironmentalEvent } from '../types/ascent.ts';
import {
  manageAscentLocationApi,
  refreshAscentEnvironmentalApi,
  refreshAscentWeatherApi,
  searchAscentWeatherLocationsApi,
  updateAscentPermissionsApi,
} from '../lib/api.ts';
import {
  loadSelectedSaHubState,
  matchSaCoordinates,
  saveSelectedSaHubState,
} from '../lib/saGeoMatcher.ts';
import { SA_LOCAL_HUBS } from '../data/saLocalHubs.ts';

interface Props {
  state: AscentEcosystemState;
  activeSection: Extract<AscentSectionKey, 'weather' | 'environmental'>;
  onStateChange: (next: AscentEcosystemState) => void;
}

const CITY_PRESETS = [
  { label: 'Johannesburg, SA', lat: -26.2041, lon: 28.0473, country: 'South Africa' },
  { label: 'Soweto Township, SA', lat: -26.2485, lon: 27.854, country: 'South Africa' },
  { label: 'Alexandra Township, SA', lat: -26.1037, lon: 28.0972, country: 'South Africa' },
  { label: 'Pretoria / Tshwane, SA', lat: -25.7479, lon: 28.2293, country: 'South Africa' },
  { label: 'Mamelodi Township, SA', lat: -25.7167, lon: 28.3667, country: 'South Africa' },
  { label: 'Cape Town, SA', lat: -33.9249, lon: 18.4241, country: 'South Africa' },
  { label: 'Khayelitsha Township, SA', lat: -34.0402, lon: 18.6776, country: 'South Africa' },
  { label: 'Durban (eThekwini), SA', lat: -29.8587, lon: 31.0218, country: 'South Africa' },
  { label: 'Umlazi Township, SA', lat: -29.9692, lon: 30.8886, country: 'South Africa' },
  { label: 'Gqeberha (Port Elizabeth), SA', lat: -33.9608, lon: 25.6022, country: 'South Africa' },
  { label: 'Mdantsane Township, SA', lat: -32.9482, lon: 27.7689, country: 'South Africa' },
  { label: 'Bloemfontein & Mangaung, SA', lat: -29.0852, lon: 26.1596, country: 'South Africa' },
  { label: 'Polokwane, SA', lat: -23.9045, lon: 29.4689, country: 'South Africa' },
  { label: 'Mbombela (Nelspruit), SA', lat: -25.4753, lon: 30.9694, country: 'South Africa' },
  { label: 'London, UK', lat: 51.5072, lon: -0.1276, country: 'United Kingdom' },
  { label: 'New York, USA', lat: 40.7128, lon: -74.006, country: 'United States' },
  { label: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503, country: 'Japan' },
];

const SA_QUICK_SELECT_HUBS = SA_LOCAL_HUBS;

export const AscentWeatherEnv: React.FC<Props> = ({ state, activeSection, onStateChange }) => {
  const [selectedLocId, setSelectedLocId] = useState<string>(state.locations[0]?.id || 'loc_home_jhb');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Global Place Search (Open-Meteo Geocoding)
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<Array<{ label: string; lat: number; lon: number; country: string }>>([]);

  // Add Location Form
  const [locLabel, setLocLabel] = useState('');
  const [locKind, setLocKind] = useState<'city' | 'home' | 'workplace'>('city');
  const [locLat, setLocLat] = useState('');
  const [locLon, setLocLon] = useState('');
  const [locCountry, setLocCountry] = useState('');

  // Environmental Filters
  const [hazardKindFilter, setHazardKindFilter] = useState<string>('all');
  const [selectedHazard, setSelectedHazard] = useState<EnvironmentalEvent | null>(null);

  const handleRefreshWeather = async (id?: string) => {
    setBusy('weather');
    setErr(null);
    setMsg(null);
    try {
      const res = await refreshAscentWeatherApi(id);
      onStateChange(res.state);
      setMsg(id ? 'Updated weather & air quality forecast for selected location.' : `Refreshed ${res.state.locations.length} weather location(s).`);
    } catch (e: any) {
      setErr(e?.message || 'Weather refresh failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleRequestDeviceLocation = async () => {
    setBusy('geo');
    setErr(null);
    setMsg(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErr('Browser geolocation API is unavailable on this device.');
      setBusy(null);
      return;
    }
    try {
      const permRes = await updateAscentPermissionsApi({ allowLocationAccess: true });
      onStateChange(permRes.state);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const lat = Number(pos.coords.latitude.toFixed(4));
            const lon = Number(pos.coords.longitude.toFixed(4));
            const saMatch = matchSaCoordinates(lat, lon);
            const prevSaved = loadSelectedSaHubState();
            saveSelectedSaHubState({
              hubId: saMatch.insideSouthAfrica ? saMatch.nearestHub.id : prevSaved.hubId,
              lastGps: {
                lat,
                lon,
                accuracyMeters: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : undefined,
                insideSouthAfrica: saMatch.insideSouthAfrica,
                detectedAt: new Date().toISOString(),
                nearestHubId: saMatch.nearestHub.id,
                nearestCityId: saMatch.nearestCity.id,
                nearestTownshipId: saMatch.nearestTownship.id,
              },
            });

            const locationLabel = saMatch.insideSouthAfrica
              ? `${saMatch.nearestHub.name} (${saMatch.nearestHubDistKm} km · Device GPS)`
              : 'Current Location (Device GPS)';

            const res = await manageAscentLocationApi({
              action: 'add',
              label: locationLabel,
              kind: 'current_permission',
              lat,
              lon,
              country: saMatch.insideSouthAfrica ? 'South Africa' : undefined,
            });
            onStateChange(res.state);
            setSelectedLocId(res.state.locations[0]?.id || selectedLocId);
            setMsg(
              saMatch.insideSouthAfrica
                ? `Detected location near ${saMatch.nearestHub.name}, ${saMatch.nearestHub.province} (${saMatch.nearestHubDistKm} km). Nearest township: ${saMatch.nearestTownship.name} (${saMatch.nearestTownshipDistKm} km) · Nearest city: ${saMatch.nearestCity.name} (${saMatch.nearestCityDistKm} km). Weather forecast synced.`
                : `Device GPS synced (${lat.toFixed(2)}, ${lon.toFixed(2)} — outside South Africa). Weather forecast updated.`
            );
          } catch (e: any) {
            setErr(e?.message || 'Could not save current location.');
          } finally {
            setBusy(null);
          }
        },
        (geoErr) => {
          setErr(`Geolocation declined or unavailable: ${geoErr.message}`);
          setBusy(null);
        },
        { timeout: 8000 }
      );
    } catch (e: any) {
      setErr(e?.message || 'Failed to update location permission.');
      setBusy(null);
    }
  };

  const handleSearchGlobalPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeQuery.trim()) return;
    setBusy('search_loc');
    setErr(null);
    try {
      const res = await searchAscentWeatherLocationsApi(placeQuery.trim());
      setPlaceResults(res.results || []);
      if (!res.results?.length) {
        setErr(`No matching global coordinates found for "${placeQuery.trim()}".`);
      }
    } catch (e: any) {
      setErr(e?.message || 'Global city search failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleQuickAddPlace = async (place: { label: string; lat: number; lon: number; country: string }) => {
    setBusy('add_loc');
    setErr(null);
    try {
      const res = await manageAscentLocationApi({
        action: 'add',
        label: place.label,
        kind: 'city',
        lat: place.lat,
        lon: place.lon,
        country: place.country,
      });
      onStateChange(res.state);
      setSelectedLocId(res.state.locations[0]?.id || selectedLocId);
      setPlaceResults([]);
      setPlaceQuery('');
      setMsg(`Added "${place.label}" and fetched live Open-Meteo forecast.`);
    } catch (e: any) {
      setErr(e?.message || 'Could not add location.');
    } finally {
      setBusy(null);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('add_loc');
    setErr(null);
    try {
      const res = await manageAscentLocationApi({
        action: 'add',
        label: locLabel.trim(),
        kind: locKind,
        lat: Number(locLat),
        lon: Number(locLon),
        country: locCountry.trim(),
      });
      onStateChange(res.state);
      setSelectedLocId(res.state.locations[0]?.id || selectedLocId);
      setLocLabel('');
      setLocLat('');
      setLocLon('');
      setLocCountry('');
      setMsg('Added monitored location and fetched forecast.');
    } catch (e: any) {
      setErr(e?.message || 'Could not add location.');
    } finally {
      setBusy(null);
    }
  };

  const handleRemoveLocation = async (id: string) => {
    setBusy(`rm_${id}`);
    try {
      const res = await manageAscentLocationApi({ action: 'remove', id });
      onStateChange(res.state);
      if (selectedLocId === id && res.state.locations.length) {
        setSelectedLocId(res.state.locations[0].id);
      }
    } catch (e: any) {
      setErr(e?.message || 'Could not remove location.');
    } finally {
      setBusy(null);
    }
  };

  const handleRefreshEnvironmental = async () => {
    setBusy('env');
    setErr(null);
    setMsg(null);
    try {
      const res = await refreshAscentEnvironmentalApi();
      onStateChange(res.state);
      setMsg(`Synced ${res.events.length} official environmental & hazard events.`);
    } catch (e: any) {
      setErr(e?.message || 'Environmental hazard sync failed.');
    } finally {
      setBusy(null);
    }
  };

  const activeWeather = state.weatherByLocation[selectedLocId];
  const filteredEvents =
    hazardKindFilter === 'all'
      ? state.environmentalEvents
      : state.environmentalEvents.filter((e) => e.kind === hazardKindFilter);

  return (
    <div className="space-y-5">
      {msg && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex justify-between">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline">Dismiss</button>
        </div>
      )}
      {err && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-900 dark:text-red-200 flex justify-between">
          <span>{err}</span>
          <button type="button" onClick={() => setErr(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* SECTION 5: WEATHER INTELLIGENCE */}
      {activeSection === 'weather' && (
        <div className="space-y-5">
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <CloudRain className="w-4 h-4 text-[#2962FF]" />
                  Weather, Air Quality &amp; Pollen Intelligence (Open-Meteo WMO/ECMWF)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Monitors current location (with explicit permission), home, workplace, and selected cities with hourly &amp; extended daily telemetry.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy === 'geo'}
                  onClick={() => void handleRequestDeviceLocation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md hover:border-[#2962FF]"
                >
                  <Compass className="w-3.5 h-3.5 text-[#089981]" />
                  {busy === 'geo' ? 'Locating...' : 'Use Current GPS Location'}
                </button>
                <button
                  type="button"
                  disabled={busy === 'weather'}
                  onClick={() => void handleRefreshWeather()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:opacity-95 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy === 'weather' ? 'animate-spin' : ''}`} />
                  Refresh All Locations
                </button>
              </div>
            </div>

            {/* Monitored Location Pills */}
            <div className="flex flex-wrap gap-2">
              {state.locations.map((loc) => {
                const snap = state.weatherByLocation[loc.id];
                return (
                  <div
                    key={loc.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      selectedLocId === loc.id
                        ? 'bg-[#2962FF] text-white border-[#2962FF]'
                        : 'border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722]'
                    }`}
                    onClick={() => setSelectedLocId(loc.id)}
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-medium">{loc.label}</span>
                    {snap?.current && (
                      <span className="font-mono-tabular font-semibold">{snap.current.temperatureC}°C</span>
                    )}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        void handleRemoveLocation(loc.id);
                      }}
                      aria-label={`Remove ${loc.label}`}
                      className="opacity-70 hover:opacity-100"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active Location Forecast Details */}
          {activeWeather?.current ? (
            <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {activeWeather.locationLabel} — {activeWeather.current.conditionLabel}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {activeWeather.provider} · Updated {new Date(activeWeather.retrievedAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRefreshWeather(selectedLocId)}
                  className="px-3 py-1.5 text-xs border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md hover:border-[#2962FF]"
                >
                  Refresh This Location
                </button>
              </div>

              {activeWeather.hazardsDetected.length > 0 && (
                <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                  <strong>Weather Threshold Alerts:</strong> {activeWeather.hazardsDetected.join(' · ')}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                <WCard label="Temperature" value={`${activeWeather.current.temperatureC}°C`} sub={`Feels like ${activeWeather.current.apparentTemperatureC}°C`} />
                <WCard label="Wind & Gusts" value={`${activeWeather.current.windKmh} km/h`} sub={`Gusts ${activeWeather.current.windGustsKmh} km/h`} />
                <WCard label="Rainfall / Humidity" value={`${activeWeather.current.precipitationMm} mm`} sub={`Humidity ${activeWeather.current.humidityPct}%`} />
                <WCard label="Pressure / Cloud" value={`${activeWeather.current.pressureHpa} hPa`} sub={`Cloud ${activeWeather.current.cloudCoverPct}%`} />
                <WCard
                  label="UV / Visibility"
                  value={activeWeather.current.uvIndex != null ? `UV ${activeWeather.current.uvIndex}` : 'UV —'}
                  sub={activeWeather.current.visibilityKm != null ? `Vis ${activeWeather.current.visibilityKm} km` : 'Vis —'}
                />
                <WCard
                  label="Air Quality (US/EU)"
                  value={activeWeather.airQuality?.usAqi != null ? `AQI ${activeWeather.airQuality.usAqi}` : 'AQI —'}
                  sub={`PM2.5 ${activeWeather.airQuality?.pm25 ?? '—'} · Grass ${activeWeather.airQuality?.pollenGrass ?? '—'}`}
                />
              </div>

              {/* Hourly Strip */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Wind className="w-3.5 h-3.5 text-[#2962FF]" />
                  24-Hour Outlook
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {activeWeather.hourly.slice(0, 12).map((hr) => (
                    <div
                      key={hr.time}
                      className="min-w-[82px] p-2 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] text-xs font-mono-tabular text-center space-y-0.5"
                    >
                      <div className="text-[11px] text-slate-500">{hr.time.slice(11, 16)}</div>
                      <div className="font-semibold text-slate-900 dark:text-white">{hr.tempC}°C</div>
                      <div className="text-[10px] text-slate-500">{hr.precipMm}mm · {hr.windKmh}k</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Extended 10-Day Forecast */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse font-mono-tabular">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-[#2A2E39] text-slate-500 text-left">
                      <th className="py-2 pr-3 font-sans">Date</th>
                      <th className="py-2 px-3">High / Low</th>
                      <th className="py-2 px-3">Rain</th>
                      <th className="py-2 px-3">Max Wind</th>
                      <th className="py-2 px-3">Max UV</th>
                      <th className="py-2 pl-3">Sunrise / Sunset</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39]">
                    {activeWeather.daily.map((d) => (
                      <tr key={d.date}>
                        <td className="py-1.5 pr-3 font-sans font-medium text-slate-900 dark:text-white">{d.date}</td>
                        <td className="py-1.5 px-3">{d.tempMaxC}° / {d.tempMinC}°C</td>
                        <td className="py-1.5 px-3">{d.precipSumMm} mm</td>
                        <td className="py-1.5 px-3">{d.windMaxKmh} km/h</td>
                        <td className="py-1.5 px-3">{d.uvMax ?? '—'}</td>
                        <td className="py-1.5 pl-3 text-slate-500">
                          {d.sunrise.slice(11, 16)} / {d.sunset.slice(11, 16)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <section className="p-8 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <CloudRain className="w-7 h-7 mx-auto text-slate-400" />
              <div>
                {activeWeather?.error || 'Click "Refresh All Locations" to retrieve live Open-Meteo weather, UV, air quality, and pollen data.'}
              </div>
            </section>
          )}

          {/* Add Any Global Location Form + Search + Presets */}
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4 text-xs">
            <div className="font-semibold text-slate-900 dark:text-white">
              Add Any Global Weather Location (Search City Worldwide, Pick Preset, or Enter Coordinates)
            </div>

            {/* Global City Search via Open-Meteo Geocoding */}
            <form onSubmit={handleSearchGlobalPlace} className="flex flex-wrap gap-2">
              <input
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                placeholder="Search any city, town, or country worldwide (e.g. Paris, Nairobi, Miami, Mumbai)..."
                className="flex-1 min-w-[240px] px-3 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
              />
              <button
                type="submit"
                disabled={busy === 'search_loc' || !placeQuery.trim()}
                className="px-3.5 py-2 bg-[#2962FF] text-white font-semibold rounded-md disabled:opacity-50"
              >
                {busy === 'search_loc' ? 'Searching...' : 'Search Worldwide'}
              </button>
            </form>

            {placeResults.length > 0 && (
              <div className="flex flex-wrap gap-2 p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39]">
                {placeResults.map((p, idx) => (
                  <button
                    key={`${p.label}_${idx}`}
                    type="button"
                    disabled={busy === 'add_loc'}
                    onClick={() => void handleQuickAddPlace(p)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#089981] font-medium"
                  >
                    <Plus className="w-3 h-3 text-[#089981]" />
                    <span>{p.label}</span>
                    <span className="text-[10px] font-mono-tabular text-slate-400">
                      ({p.lat.toFixed(2)}, {p.lon.toFixed(2)})
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <select
                defaultValue=""
                aria-label="Quick-add any South African city or township"
                onChange={(e) => {
                  const hub = SA_QUICK_SELECT_HUBS.find((h) => h.id === e.target.value);
                  if (!hub) return;
                  void handleQuickAddPlace({
                    label: `${hub.name} (${hub.kind === 'township' ? 'Township' : 'City'}, ${hub.province})`,
                    lat: hub.lat,
                    lon: hub.lon,
                    country: 'South Africa',
                  });
                  e.target.value = '';
                }}
                className="px-2.5 py-2 min-h-[40px] rounded-md bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-900 dark:text-slate-100"
              >
                <option value="">+ Quick-add any SA City or Township ({SA_QUICK_SELECT_HUBS.length} across 9 provinces)...</option>
                {SA_QUICK_SELECT_HUBS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} — {h.kind === 'township' ? 'Township' : 'City'} ({h.province})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CITY_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setLocLabel(p.label);
                    setLocLat(String(p.lat));
                    setLocLon(String(p.lon));
                    setLocCountry(p.country);
                  }}
                  className="px-2.5 py-1 border border-[#E2E8F0] dark:border-[#2A2E39] rounded hover:border-[#2962FF]"
                >
                  + {p.label}
                </button>
              ))}
            </div>
            <form onSubmit={handleAddLocation} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <input
                required
                value={locLabel}
                onChange={(e) => setLocLabel(e.target.value)}
                placeholder="City / Hub name"
                className="sm:col-span-2 px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
              />
              <select
                value={locKind}
                onChange={(e) => setLocKind(e.target.value as any)}
                className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
              >
                <option value="city">Selected City</option>
                <option value="home">Home</option>
                <option value="workplace">Workplace</option>
              </select>
              <div className="flex gap-1.5">
                <input
                  required
                  type="number"
                  step="any"
                  value={locLat}
                  onChange={(e) => setLocLat(e.target.value)}
                  placeholder="Lat"
                  className="w-1/2 px-2 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                />
                <input
                  required
                  type="number"
                  step="any"
                  value={locLon}
                  onChange={(e) => setLocLon(e.target.value)}
                  placeholder="Lon"
                  className="w-1/2 px-2 py-2 font-mono-tabular bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-md"
                />
              </div>
              <button
                type="submit"
                disabled={busy === 'add_loc'}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#2962FF] text-white font-semibold rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Location
              </button>
            </form>
          </section>
        </div>
      )}

      {/* SECTION 7: ENVIRONMENTAL MONITORING */}
      {activeSection === 'environmental' && (
        <div className="space-y-5">
          <section className="p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#D97706]" />
                  Environmental &amp; Global Hazard Monitoring (USGS · NASA EONET · GDACS)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time earthquake, tsunami, wildfire, volcano, severe storm, flood, and landslide tracking with official agency references.
                </p>
              </div>
              <button
                type="button"
                disabled={busy === 'env'}
                onClick={() => void handleRefreshEnvironmental()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2962FF] text-white rounded-md hover:opacity-95 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy === 'env' ? 'animate-spin' : ''}`} />
                {busy === 'env' ? 'Polling Feeds...' : 'Sync Hazard Feeds'}
              </button>
            </div>

            {state.environmentalProvidersStatus.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {state.environmentalProvidersStatus.map((ps) => (
                  <div
                    key={ps.provider}
                    className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] flex items-center justify-between"
                  >
                    <span className="font-medium text-slate-900 dark:text-white">{ps.provider}</span>
                    <span className={ps.status === 'live' ? 'text-[#089981] font-semibold' : 'text-[#F23645]'}>
                      {ps.status}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Equirectangular Global SVG Hazard Map */}
            <HazardWorldMap events={filteredEvents} onSelect={setSelectedHazard} selectedId={selectedHazard?.id} />

            {selectedHazard && (
              <div className="p-3.5 rounded-lg border border-[#2962FF]/40 bg-[#2962FF]/5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{selectedHazard.title}</div>
                  <div className="text-slate-600 dark:text-slate-300">
                    {selectedHazard.location} · {selectedHazard.officialReference} · {new Date(selectedHazard.occurredAt).toLocaleString()}
                  </div>
                </div>
                {selectedHazard.url && (
                  <a
                    href={selectedHazard.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#2962FF] hover:underline"
                  >
                    Official Bulletin <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            {/* Kind Filter Bar */}
            <div className="flex flex-wrap gap-1.5 text-xs">
              {['all', 'earthquake', 'tsunami', 'wildfire', 'volcano', 'storm', 'flood', 'landslide'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setHazardKindFilter(k)}
                  className={`px-2.5 py-1 rounded capitalize border ${
                    hazardKindFilter === k
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                      : 'border-[#E2E8F0] dark:border-[#2A2E39] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>

            {filteredEvents.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No environmental hazard events in this filter yet. Click "Sync Hazard Feeds" to pull live USGS, NASA EONET, and GDACS bulletins.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A2E39] max-h-96 overflow-y-auto text-xs">
                {filteredEvents.map((ev, idx) => (
                  <div key={`${ev.id}::${ev.occurredAt}::${idx}`} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Waves className="w-3.5 h-3.5 text-[#D97706]" />
                        <span>[{ev.kind.toUpperCase()}]</span>
                        <span>{ev.title}</span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {ev.officialReference} · {ev.location} · {new Date(ev.occurredAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 font-mono-tabular">
                      <span
                        className={`uppercase font-semibold ${
                          ev.severity === 'critical'
                            ? 'text-[#F23645]'
                            : ev.severity === 'high'
                            ? 'text-[#D97706]'
                            : 'text-[#089981]'
                        }`}
                      >
                        {ev.severity}
                      </span>
                      {ev.url && (
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#2962FF] hover:underline"
                        >
                          Source
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

const WCard: React.FC<{ label: string; value: string; sub: string }> = ({ label, value, sub }) => (
  <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39]">
    <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
    <div className="text-sm font-mono-tabular font-semibold text-slate-900 dark:text-white">{value}</div>
    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{sub}</div>
  </div>
);

const HazardWorldMap: React.FC<{
  events: EnvironmentalEvent[];
  selectedId?: string;
  onSelect: (ev: EnvironmentalEvent) => void;
}> = ({ events, selectedId, onSelect }) => {
  const W = 720;
  const H = 260;
  const proj = (lat: number, lon: number) => ({
    x: ((lon + 180) / 360) * W,
    y: ((90 - lat) / 180) * H,
  });

  return (
    <div className="w-full rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] p-2 overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56 select-none" role="img" aria-label="Global Environmental Hazard Map">
        {/* Latitude / Longitude Graticule */}
        {[-60, -30, 0, 30, 60].map((lat) => {
          const y = ((90 - lat) / 180) * H;
          return <line key={lat} x1={0} y1={y} x2={W} y2={y} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="2 4" />;
        })}
        {[-120, -60, 0, 60, 120].map((lon) => {
          const x = ((lon + 180) / 360) * W;
          return <line key={lon} x1={x} y1={0} x2={x} y2={H} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="2 4" />;
        })}
        {/* Simplified Continental Silhouettes */}
        <path
          d="M90,45 L175,40 L185,95 L145,120 L110,100 Z M185,135 L235,145 L220,215 L195,215 L180,175 Z M315,50 L395,40 L405,88 L325,92 Z M325,105 L395,105 L410,185 L360,210 L335,165 Z M415,45 L590,42 L610,115 L520,130 L430,105 Z M545,160 L620,165 L615,210 L550,205 Z"
          fill="currentColor"
          className="text-slate-200/80 dark:text-slate-800/80"
        />
        {events
          .filter((e) => typeof e.lat === 'number' && typeof e.lon === 'number')
          .map((ev, idx) => {
            const p = proj(ev.lat as number, ev.lon as number);
            const fill =
              ev.severity === 'critical'
                ? '#F23645'
                : ev.severity === 'high'
                ? '#D97706'
                : ev.severity === 'moderate'
                ? '#2962FF'
                : '#089981';
            const sel = ev.id === selectedId;
            return (
              <g key={`${ev.id}::${ev.occurredAt}::${idx}`} onClick={() => onSelect(ev)} className="cursor-pointer">
                <circle cx={p.x} cy={p.y} r={sel ? 8 : 5} fill={fill} fillOpacity={0.25} />
                <circle cx={p.x} cy={p.y} r={sel ? 4.5 : 3} fill={fill} stroke="#FFFFFF" strokeWidth="1" />
              </g>
            );
          })}
      </svg>
    </div>
  );
};
