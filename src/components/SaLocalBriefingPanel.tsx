import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Check,
  CloudRain,
  Compass,
  Copy,
  LocateFixed,
  MapPin,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  SA_LOCAL_HUBS,
  SA_PROVINCES,
  type SaHubKind,
  type SaLocalHub,
  type SaProvince,
} from '../data/saLocalHubs.ts';
import {
  buildSaLocalBriefingText,
  detectDeviceSaLocation,
  getSaHubById,
  haversineKm,
  loadSelectedSaHubState,
  matchSaCoordinates,
  saveSelectedSaHubState,
  searchSaHubs,
  type PersistedSaHubState,
  type SaGeoMatch,
} from '../lib/saGeoMatcher.ts';
import type { AscentEcosystemState, WeatherSnapshot } from '../types/ascent.ts';
import {
  manageAscentLocationApi,
  updateAscentPermissionsApi,
} from '../lib/api.ts';

export interface SaLocalBriefingPanelProps {
  ascentState?: AscentEcosystemState | null;
  onAscentStateChange?: (next: AscentEcosystemState) => void;
  onOpenWeather?: () => void;
  compact?: boolean;
  onRecordAuditNote?: (note: string) => void;
}

export const SaLocalBriefingPanel: React.FC<SaLocalBriefingPanelProps> = ({
  ascentState,
  onAscentStateChange,
  onOpenWeather,
  compact = false,
  onRecordAuditNote,
}) => {
  const [savedState, setSavedState] = useState<PersistedSaHubState>(() => loadSelectedSaHubState());
  const [province, setProvince] = useState<SaProvince | 'All'>('All');
  const [kindFilter, setKindFilter] = useState<SaHubKind | 'all'>('all');
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [syncingWeather, setSyncingWeather] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const syncFromEvent = () => setSavedState(loadSelectedSaHubState());
    window.addEventListener('scav-sa-hub-updated', syncFromEvent);
    return () => window.removeEventListener('scav-sa-hub-updated', syncFromEvent);
  }, []);

  const activeHub: SaLocalHub = useMemo(() => getSaHubById(savedState.hubId), [savedState.hubId]);

  const activeGeoMatch: SaGeoMatch | null = useMemo(() => {
    if (!savedState.lastGps) return null;
    return matchSaCoordinates(savedState.lastGps.lat, savedState.lastGps.lon);
  }, [savedState.lastGps]);

  const filteredHubs = useMemo(
    () => searchSaHubs({ query, province, kind: kindFilter }),
    [query, province, kindFilter]
  );

  // Find matching weather snapshot from ASCENT if coordinates or label match closely
  const matchedWeather: WeatherSnapshot | null = useMemo(() => {
    if (!ascentState) return null;
    const snaps = Object.values(ascentState.weatherByLocation || {});
    for (const snap of snaps) {
      if (!snap.current) continue;
      if (haversineKm(snap.lat, snap.lon, activeHub.lat, activeHub.lon) <= 35) {
        return snap;
      }
      if (snap.locationLabel.toLowerCase().includes(activeHub.name.toLowerCase())) {
        return snap;
      }
    }
    return null;
  }, [ascentState, activeHub]);

  const selectHub = (hub: SaLocalHub, customNotice?: string) => {
    const next = saveSelectedSaHubState({
      ...savedState,
      hubId: hub.id,
    });
    setSavedState(next);
    if (customNotice) {
      setNotice({ kind: 'ok', text: customNotice });
    }
  };

  const syncHubToWeather = async (hub: SaLocalHub, silent = false) => {
    if (!onAscentStateChange) return;
    setSyncingWeather(true);
    try {
      const res = await manageAscentLocationApi({
        action: 'add',
        label: `${hub.name} (${hub.kind === 'township' ? 'Township' : 'City'}, ${hub.province})`,
        kind: 'city',
        lat: hub.lat,
        lon: hub.lon,
        country: 'South Africa',
      });
      onAscentStateChange(res.state);
      if (!silent) {
        setNotice({
          kind: 'ok',
          text: `Synced ${hub.name} (${hub.province}) to ASCENT Weather Watch and refreshed telemetry.`,
        });
      }
    } catch (err: any) {
      if (!silent) {
        setNotice({
          kind: 'warn',
          text: err?.message || `Saved ${hub.name} locally, but live weather sync requires internet access.`,
        });
      }
    } finally {
      setSyncingWeather(false);
    }
  };

  const handleGeolocate = async () => {
    setLocating(true);
    setNotice(null);
    try {
      if (onAscentStateChange && ascentState && !ascentState.permissions.allowLocationAccess) {
        try {
          const permRes = await updateAscentPermissionsApi({ allowLocationAccess: true });
          onAscentStateChange(permRes.state);
        } catch {
          // Proceed cleanly even if permission API call is offline
        }
      }

      const detected = await detectDeviceSaLocation();
      const { match, lat, lon, accuracyMeters } = detected;

      const nextHubId = match.insideSouthAfrica ? match.nearestHub.id : savedState.hubId;
      const next = saveSelectedSaHubState({
        hubId: nextHubId,
        lastGps: {
          lat,
          lon,
          accuracyMeters,
          insideSouthAfrica: match.insideSouthAfrica,
          detectedAt: new Date().toISOString(),
          nearestHubId: match.nearestHub.id,
          nearestCityId: match.nearestCity.id,
          nearestTownshipId: match.nearestTownship.id,
        },
      });
      setSavedState(next);

      if (match.insideSouthAfrica) {
        setProvince('All');
        setKindFilter('all');
        setQuery('');
        setNotice({
          kind: 'ok',
          text: `Located near ${match.nearestHub.name} (${match.nearestHubDistKm} km, ${match.nearestHub.province}). Nearest township: ${match.nearestTownship.name} (${match.nearestTownshipDistKm} km) · Nearest city: ${match.nearestCity.name} (${match.nearestCityDistKm} km).`,
        });
        onRecordAuditNote?.(
          `SA Geolocation matched ${match.nearestHub.name} (${match.nearestHubDistKm} km away).`
        );
        if (onAscentStateChange) {
          void syncHubToWeather(match.nearestHub, true);
        }
      } else {
        setNotice({
          kind: 'warn',
          text: `GPS coordinates (${lat.toFixed(2)}, ${lon.toFixed(2)}) are outside South Africa (${match.nearestHubDistKm.toLocaleString()} km from ${match.nearestHub.name}). Keeping "${activeHub.name}" selected — pick any SA city or township below to inspect.`,
        });
      }
    } catch (err: any) {
      setNotice({
        kind: 'err',
        text: err?.message || 'Could not detect device location. Choose a city or township manually.',
      });
    } finally {
      setLocating(false);
    }
  };

  const handleCopyBriefing = async () => {
    const text = buildSaLocalBriefingText(activeHub, matchedWeather, activeGeoMatch);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      setNotice({ kind: 'ok', text: `Copied ${activeHub.name} local briefing & growth intel.` });
    } catch {
      setNotice({
        kind: 'warn',
        text: 'Clipboard permission blocked; use Export / Report or copy text directly from screen.',
      });
    }
  };

  const cityCount = useMemo(() => SA_LOCAL_HUBS.filter((h) => h.kind === 'city').length, []);
  const townshipCount = useMemo(() => SA_LOCAL_HUBS.filter((h) => h.kind === 'township').length, []);

  return (
    <div className="space-y-4">
      {/* Header & Geolocation Strip */}
      <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#089981]">
              South Africa Local Intelligence · {cityCount} Cities · {townshipCount} Townships · 9 Provinces
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white mt-0.5 break-words">
              SA Cities, Townships, Geolocation &amp; Business Growth
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              Detect where you are in South Africa or browse any metro and township for local operational context, thriving sectors, and practical growth opportunities.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={locating}
              onClick={() => void handleGeolocate()}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[44px] text-xs font-semibold bg-[#089981] text-white rounded-lg hover:opacity-95 disabled:opacity-60 transition"
            >
              <LocateFixed className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
              {locating ? 'Locating in SA...' : 'Detect My Location in SA'}
            </button>
            {onAscentStateChange && (
              <button
                type="button"
                disabled={syncingWeather}
                onClick={() => void syncHubToWeather(activeHub)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-medium border border-[#E2E8F0] dark:border-[#2A2E39] rounded-lg hover:border-[#2962FF] disabled:opacity-50"
              >
                <CloudRain className={`w-3.5 h-3.5 text-[#2962FF] ${syncingWeather ? 'animate-spin' : ''}`} />
                {syncingWeather ? 'Syncing Weather...' : 'Sync Hub to Weather'}
              </button>
            )}
          </div>
        </div>

        {/* GPS Match Readout if detected */}
        {activeGeoMatch && savedState.lastGps && (
          <div className="p-3 rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] bg-[#F8FAFC] dark:bg-[#131722] text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#089981] shrink-0" />
                <span className="break-words">
                  {activeGeoMatch.insideSouthAfrica
                    ? `GPS Match (${savedState.lastGps.lat.toFixed(3)}, ${savedState.lastGps.lon.toFixed(3)}) — In South Africa`
                    : `GPS Outside South Africa (${savedState.lastGps.lat.toFixed(2)}, ${savedState.lastGps.lon.toFixed(2)})`}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                Nearest City: <strong>{activeGeoMatch.nearestCity.name}</strong> ({activeGeoMatch.nearestCityDistKm} km) · Nearest Township:{' '}
                <strong>{activeGeoMatch.nearestTownship.name}</strong> ({activeGeoMatch.nearestTownshipDistKm} km)
                {savedState.lastGps.accuracyMeters ? ` · Accuracy ~${savedState.lastGps.accuracyMeters}m` : ''}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => selectHub(activeGeoMatch.nearestTownship)}
                className={`px-3 py-2 min-h-[40px] rounded-md text-xs font-medium border transition ${
                  activeHub.id === activeGeoMatch.nearestTownship.id
                    ? 'bg-[#2962FF] text-white border-[#2962FF]'
                    : 'bg-white dark:bg-[#1E222D] border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF]'
                }`}
              >
                Nearest Township: {activeGeoMatch.nearestTownship.name}
              </button>
              <button
                type="button"
                onClick={() => selectHub(activeGeoMatch.nearestCity)}
                className={`px-3 py-2 min-h-[40px] rounded-md text-xs font-medium border transition ${
                  activeHub.id === activeGeoMatch.nearestCity.id
                    ? 'bg-[#2962FF] text-white border-[#2962FF]'
                    : 'bg-white dark:bg-[#1E222D] border-[#E2E8F0] dark:border-[#2A2E39] hover:border-[#2962FF]'
                }`}
              >
                Nearest City: {activeGeoMatch.nearestCity.name}
              </button>
            </div>
          </div>
        )}

        {notice && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
              notice.kind === 'ok'
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                : notice.kind === 'warn'
                  ? 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                  : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200'
            }`}
          >
            <span className="break-words">{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
          <div className="sm:col-span-5 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search city, township, sector, or opportunity..."
              className="w-full min-h-[44px] pl-8 pr-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              value={province}
              onChange={(e) => setProvince(e.target.value as SaProvince | 'All')}
              aria-label="Filter by South African province"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] text-slate-900 dark:text-slate-100"
            >
              <option value="All">All 9 Provinces ({SA_LOCAL_HUBS.length} Hubs)</option>
              {SA_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p} ({SA_LOCAL_HUBS.filter((h) => h.province === p).length})
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3 flex gap-1.5">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'city', label: 'Cities' },
                { key: 'township', label: 'Townships' },
              ] as const
            ).map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => setKindFilter(k.key)}
                className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-lg font-medium border transition ${
                  kindFilter === k.key
                    ? 'bg-[#2962FF] text-white border-[#2962FF]'
                    : 'bg-[#F8FAFC] dark:bg-[#131722] border-[#E2E8F0] dark:border-[#2A2E39] text-slate-700 dark:text-slate-300'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>

        {/* Selectable Hubs List */}
        {filteredHubs.length === 0 ? (
          <div className="p-4 rounded-lg border border-dashed border-[#E2E8F0] dark:border-[#2A2E39] text-center text-xs text-slate-500">
            No South African cities or townships matched that filter.
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 ${
              compact ? 'max-h-56 overflow-y-auto pr-1' : 'max-h-64 overflow-y-auto pr-1'
            }`}
          >
            {filteredHubs.map((hub) => {
              const selected = hub.id === activeHub.id;
              const distKm =
                activeGeoMatch && savedState.lastGps
                  ? haversineKm(savedState.lastGps.lat, savedState.lastGps.lon, hub.lat, hub.lon)
                  : null;
              return (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => selectHub(hub)}
                  className={`p-3 min-h-[44px] rounded-lg border text-left transition flex items-start justify-between gap-2 ${
                    selected
                      ? 'bg-[#2962FF]/10 border-[#2962FF] text-slate-900 dark:text-white'
                      : 'bg-[#F8FAFC] dark:bg-[#131722] border-[#E2E8F0] dark:border-[#2A2E39] text-slate-800 dark:text-slate-200 hover:border-[#2962FF]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs truncate flex items-center gap-1.5">
                      <MapPin className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-[#2962FF]' : 'text-slate-400'}`} />
                      <span className="truncate">{hub.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {hub.kind === 'township' ? 'Township' : 'City'} · {hub.province}
                    </div>
                  </div>
                  {distKm !== null && (
                    <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                      {distKm < 1000 ? `${distKm} km` : `${Math.round(distKm)} km`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Hub Briefing, Thriving Businesses & Growth Opportunities */}
      <section className="p-4 sm:p-5 bg-white dark:bg-[#1E222D] border border-[#E2E8F0] dark:border-[#2A2E39] rounded-xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#2A2E39]">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2962FF]">
              {activeHub.kind === 'township' ? 'South African Township' : 'South African City'} · {activeHub.province} · {activeHub.municipality}
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white break-words">
              {activeHub.name}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeHub.corridor}
            </p>
            <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              Coordinates: {activeHub.lat.toFixed(4)}, {activeHub.lon.toFixed(4)}
              {matchedWeather?.current && (
                <>
                  {' '}
                  · Live Weather ({matchedWeather.locationLabel}): {matchedWeather.current.temperatureC}°C,{' '}
                  {matchedWeather.current.conditionLabel}, wind {matchedWeather.current.windKmh} km/h
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyBriefing()}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-xs font-medium hover:border-[#2962FF]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#089981]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Briefing'}
            </button>
            {onOpenWeather && (
              <button
                type="button"
                onClick={onOpenWeather}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg border border-[#E2E8F0] dark:border-[#2A2E39] text-xs font-medium hover:border-[#2962FF]"
              >
                <CloudRain className="w-3.5 h-3.5 text-[#2962FF]" />
                Open Weather
              </button>
            )}
          </div>
        </div>

        {/* Local Briefing Focus */}
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#089981]" />
            Daily Local &amp; Corridor Briefing
          </div>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
            {activeHub.briefingFocus.map((item, idx) => (
              <li
                key={idx}
                className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] leading-relaxed break-words"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Thriving Businesses & Growth Opportunities */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#2962FF]" />
              Thriving Businesses in {activeHub.name}
            </div>
            <div className="space-y-2.5">
              {activeHub.thrivingBusinesses.map((biz, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1.5 text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
                    <span className="break-words">{biz.sector}</span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                    <strong className="text-slate-600 dark:text-slate-400">Active operators:</strong> {biz.examples}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                    <strong className="text-slate-600 dark:text-slate-300">Why it thrives:</strong> {biz.whyItThrives}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#089981]" />
              Opportunities for Growth in {activeHub.name}
            </div>
            <div className="space-y-2.5">
              {activeHub.growthOpportunities.map((opp, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg bg-[#F8FAFC] dark:bg-[#131722] border border-[#E2E8F0] dark:border-[#2A2E39] space-y-1.5 text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-white break-words">
                    {opp.title}
                  </div>
                  <div className="text-slate-700 dark:text-slate-300 leading-relaxed break-words">
                    <strong className="text-slate-600 dark:text-slate-400">Demand driver:</strong> {opp.demandDriver}
                  </div>
                  <div className="text-[#089981] dark:text-emerald-400 leading-relaxed break-words">
                    <strong>Practical entry path:</strong> {opp.entryPath}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-[#E2E8F0] dark:border-[#2A2E39]">
          Structured local economic baseline for {activeHub.name} ({activeHub.municipality}). Verify municipal trading permits, commercial zoning, electricity/water schedules, and neighbourhood footfall on the ground before committing capital.
        </p>
      </section>
    </div>
  );
};
