import type {
  CrossDomainBaselineResult,
  CrossDomainDomain,
  CrossDomainFinding,
  CrossDomainLink,
  CrossDomainLinkClass,
  CrossDomainLinkVerdict,
  CrossDomainState,
} from '../src/types/ascent.ts';

export const CROSS_DOMAIN_DOMAINS: CrossDomainDomain[] = [
  'weather',
  'environmental',
  'global',
  'economic',
  'trading',
  'research',
];

export const CO_OCCURRENCE_CAUTION =
  'Time and place overlap only. The engine makes no causal claim.';

export function createDefaultCrossDomainState(): CrossDomainState {
  return {
    windowDays: 7,
    maxDistanceKm: 500,
    findings: [],
    links: [],
    baseline: null,
    lastUpdatedAt: new Date().toISOString(),
  };
}

export function isSafeHttpUrl(raw: string): boolean {
  const s = String(raw || '').trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseTimestampMs(raw: string): number | null {
  const t = Date.parse(String(raw || '').trim());
  return Number.isFinite(t) ? t : null;
}

export function makeLinkId(aId: string, bId: string): string {
  return aId < bId ? `xd_${aId}__${bId}` : `xd_${bId}__${aId}`;
}

export function computeCrossDomainLinks(state: CrossDomainState): CrossDomainLink[] {
  const windowDays = Math.max(0, Math.min(90, Number(state.windowDays) || 7));
  const maxDistKm = Math.max(10, Math.min(20000, Number(state.maxDistanceKm) || 500));
  const existingById = new Map((state.links || []).map((l) => [l.id, l]));
  const out: CrossDomainLink[] = [];

  for (let i = 0; i < state.findings.length; i++) {
    const a = state.findings[i];
    const tA = parseTimestampMs(a.date);
    if (tA === null) continue;

    for (let j = i + 1; j < state.findings.length; j++) {
      const b = state.findings[j];
      if (a.domain === b.domain) continue;
      const tB = parseTimestampMs(b.date);
      if (tB === null) continue;

      const daysApart = Math.round((Math.abs(tA - tB) / 86400000) * 10) / 10;
      if (daysApart > windowDays) continue;

      let distanceKm: number | null = null;
      if (
        a.lat !== null &&
        a.lon !== null &&
        b.lat !== null &&
        b.lon !== null &&
        Number.isFinite(a.lat) &&
        Number.isFinite(a.lon) &&
        Number.isFinite(b.lat) &&
        Number.isFinite(b.lon)
      ) {
        distanceKm = Math.round(haversineKm(a.lat, a.lon, b.lat, b.lon) * 10) / 10;
        if (distanceKm > maxDistKm) continue;
      }

      const id = makeLinkId(a.id, b.id);
      const prev = existingById.get(id);
      out.push({
        id,
        aId: a.id < b.id ? a.id : b.id,
        bId: a.id < b.id ? b.id : a.id,
        aTitle: a.id < b.id ? a.title : b.title,
        bTitle: a.id < b.id ? b.title : a.title,
        aDomain: a.id < b.id ? a.domain : b.domain,
        bDomain: a.id < b.id ? b.domain : a.domain,
        daysApart,
        distanceKm,
        cls: prev?.cls || 'co_occurrence',
        verdict: prev?.verdict || 'unreviewed',
        caution:
          prev?.cls && prev.cls !== 'co_occurrence'
            ? prev.caution || CO_OCCURRENCE_CAUTION
            : CO_OCCURRENCE_CAUTION,
        reason: prev?.reason || '',
        supportingQuote: prev?.supportingQuote || '',
        supportingUrl: prev?.supportingUrl || '',
        counterEvidence: prev?.counterEvidence || '',
        updatedAt: prev?.updatedAt || new Date().toISOString(),
      });
    }
  }

  out.sort((x, y) => x.daysApart - y.daysApart);
  return out;
}

export function setCrossDomainLinkClass(
  link: CrossDomainLink,
  params: {
    cls?: CrossDomainLinkClass;
    verdict?: CrossDomainLinkVerdict;
    reason?: string;
    supportingQuote?: string;
    supportingUrl?: string;
    counterEvidence?: string;
  }
): CrossDomainLink {
  const nextCls = params.cls ?? link.cls;
  const reason = (params.reason ?? link.reason ?? '').trim();
  const supportingQuote = (params.supportingQuote ?? link.supportingQuote ?? '').trim();
  const supportingUrl = (params.supportingUrl ?? link.supportingUrl ?? '').trim();
  const counterEvidence = (params.counterEvidence ?? link.counterEvidence ?? '').trim();
  const verdict = params.verdict ?? link.verdict;

  if (nextCls === 'documented_relationship') {
    if (supportingQuote.length < 25) {
      throw new Error(
        'Documented relationship requires a verbatim supporting quote of at least 25 characters.'
      );
    }
    if (!isSafeHttpUrl(supportingUrl)) {
      throw new Error(
        'Documented relationship requires a valid http/https primary source URL.'
      );
    }
  }

  if (nextCls === 'inference' && reason.length < 15) {
    throw new Error(
      'Inference classification requires a written analytical reason of at least 15 characters.'
    );
  }

  const caution =
    nextCls === 'co_occurrence'
      ? CO_OCCURRENCE_CAUTION
      : nextCls === 'inference'
      ? 'Human inference only — not a directly documented causal chain.'
      : 'Documented relationship backed by cited source quote and URL.';

  return {
    ...link,
    cls: nextCls,
    verdict,
    reason,
    supportingQuote,
    supportingUrl,
    counterEvidence,
    caution,
    updatedAt: new Date().toISOString(),
  };
}

export function computeCrossDomainMetrics(links: CrossDomainLink[]) {
  const total = links.length;
  const reviewed = links.filter((l) => l.verdict !== 'unreviewed').length;
  const useful = links.filter((l) => l.verdict === 'useful').length;
  const coincidence = links.filter((l) => l.verdict === 'coincidence').length;
  const useless = links.filter((l) => l.verdict === 'useless' || l.verdict === 'disproved').length;
  const documented = links.filter((l) => l.cls === 'documented_relationship').length;

  const precisionPct = reviewed > 0 ? Math.round((useful / reviewed) * 100) : null;
  const uselessRatePct = reviewed > 0 ? Math.round(((useless + coincidence) / reviewed) * 100) : null;

  let verdict = 'INSUFFICIENT REVIEW DATA';
  if (reviewed >= 3) {
    if ((uselessRatePct ?? 0) >= 60) {
      verdict = 'HIGH USELESS LINK RATE — RAISE EVIDENCE THRESHOLD';
    } else if ((precisionPct ?? 0) >= 60) {
      verdict = 'ACCEPTABLE CO-OCCURRENCE SIGNAL';
    } else {
      verdict = 'MIXED PRECISION — HUMAN ADJUDICATION NEEDED';
    }
  }

  return {
    total,
    reviewed,
    useful,
    coincidence,
    useless,
    documented,
    precisionPct,
    uselessRatePct,
    verdict,
  };
}

export function runXdMonteCarloBaseline(
  state: CrossDomainState,
  runs = 200,
  seed = 1337
): CrossDomainBaselineResult {
  const observedLinks = (state.links || []).length;
  if (state.findings.length < 2) {
    return {
      runs,
      seed,
      observedLinks,
      randomMean: 0,
      randomMax: 0,
      verdict: 'Need at least 2 findings across different domains to run baseline.',
      ranAt: new Date().toISOString(),
    };
  }

  const dates = state.findings.map((f) => f.date);
  let s = seed >>> 0;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  let sum = 0;
  let max = 0;
  for (let r = 0; r < runs; r++) {
    const shuffled = [...dates];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const permFindings = state.findings.map((f, idx) => ({ ...f, date: shuffled[idx] }));
    const count = computeCrossDomainLinks({
      ...state,
      findings: permFindings,
      links: [],
    }).length;
    sum += count;
    if (count > max) max = count;
  }

  const randomMean = Math.round((sum / runs) * 100) / 100;
  let verdict = 'Observed links match random permutation baseline — treat overlaps as coincidence.';
  if (observedLinks > randomMean * 1.5 && observedLinks >= 2) {
    verdict = `Observed (${observedLinks}) exceeds random-date baseline (${randomMean} mean, ${max} max). Inspect individually before concluding causality.`;
  }

  return {
    runs,
    seed,
    observedLinks,
    randomMean,
    randomMax: max,
    verdict,
    ranAt: new Date().toISOString(),
  };
}

export function parseEonetEvents(payload: any): CrossDomainFinding[] {
  const events = Array.isArray(payload?.events) ? payload.events : [];
  const out: CrossDomainFinding[] = [];
  for (const ev of events.slice(0, 20)) {
    const geom = Array.isArray(ev?.geometry) && ev.geometry.length ? ev.geometry[ev.geometry.length - 1] : null;
    if (!geom) continue;
    let lon: number | null = null;
    let lat: number | null = null;
    if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
      lon = Number(geom.coordinates[0]);
      lat = Number(geom.coordinates[1]);
    } else if (
      geom.type === 'Polygon' &&
      Array.isArray(geom.coordinates?.[0]) &&
      geom.coordinates[0].length > 0
    ) {
      const pts = geom.coordinates[0] as number[][];
      lon = pts.reduce((a, p) => a + Number(p[0] || 0), 0) / pts.length;
      lat = pts.reduce((a, p) => a + Number(p[1] || 0), 0) / pts.length;
    }
    const cat = ev?.categories?.[0]?.title || 'Natural event';
    const dt = String(geom.date || ev.closed || new Date().toISOString()).slice(0, 10);
    out.push({
      id: `eonet_${String(ev.id || ev.title || dt).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)}`,
      domain: 'environmental',
      title: String(ev.title || 'NASA EONET Event'),
      summary: `${cat} tracked via NASA Earth Observatory Natural Event Tracker.`,
      date: dt,
      lat: Number.isFinite(lat as number) ? lat : null,
      lon: Number.isFinite(lon as number) ? lon : null,
      sourceName: 'NASA EONET',
      url: String(ev.link || 'https://eonet.gsfc.nasa.gov/'),
      metricValue: cat,
      createdAt: new Date().toISOString(),
    });
  }
  return out;
}

export async function fetchXdUsgsQuakes(minMagnitude = 4.5): Promise<CrossDomainFinding[]> {
  const url =
    minMagnitude >= 4.5
      ? 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson'
      : 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson';
  const res = await fetch(url, { headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' } });
  if (!res.ok) throw new Error(`USGS returned HTTP ${res.status}`);
  const data = (await res.json()) as any;
  const features = Array.isArray(data?.features) ? data.features : [];
  return features.slice(0, 20).map((f: any) => {
    const coords = f?.geometry?.coordinates || [];
    const props = f?.properties || {};
    const dt = props.time ? new Date(Number(props.time)).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
    const mag = props.mag != null ? `M${Number(props.mag).toFixed(1)}` : 'Earthquake';
    return {
      id: `usgs_${String(f.id || dt).replace(/[^a-zA-Z0-9_-]/g, '')}`,
      domain: 'environmental',
      title: `${mag} — ${String(props.place || 'Seismic event')}`,
      summary: `USGS recorded seismic event (${mag}) at depth ${Number(coords[2] || 0).toFixed(1)} km.`,
      date: dt,
      lat: Number.isFinite(Number(coords[1])) ? Number(coords[1]) : null,
      lon: Number.isFinite(Number(coords[0])) ? Number(coords[0]) : null,
      locationLabel: String(props.place || ''),
      sourceName: 'USGS Earthquake Hazards',
      url: String(props.url || 'https://earthquake.usgs.gov/'),
      metricValue: mag,
      createdAt: new Date().toISOString(),
    };
  });
}

export async function fetchXdNasaEonet(): Promise<CrossDomainFinding[]> {
  const res = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=18', {
    headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' },
  });
  if (!res.ok) throw new Error(`NASA EONET returned HTTP ${res.status}`);
  const payload = await res.json();
  return parseEonetEvents(payload);
}

export async function fetchXdOpenMeteo(
  locations: Array<{ id: string; label: string; lat: number; lon: number }>
): Promise<CrossDomainFinding[]> {
  const out: CrossDomainFinding[] = [];
  const targets = locations.slice(0, 6);
  for (const loc of targets) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      loc.lat
    )}&longitude=${encodeURIComponent(
      loc.lon
    )}&daily=temperature_2m_max,precipitation_sum,wind_speed_10m_max&timezone=auto&forecast_days=5`;
    const res = await fetch(url);
    if (!res.ok) continue;
    const data = (await res.json()) as any;
    const d = data?.daily;
    if (!d || !Array.isArray(d.time)) continue;
    for (let i = 0; i < d.time.length; i++) {
      const tmax = Number(d.temperature_2m_max?.[i] ?? 0);
      const rain = Number(d.precipitation_sum?.[i] ?? 0);
      const wind = Number(d.wind_speed_10m_max?.[i] ?? 0);
      const exceedance = tmax >= 35 || rain >= 20 || wind >= 50;
      if (i === 0 || exceedance) {
        const flags = [
          tmax >= 35 ? `High heat ${tmax}°C` : null,
          rain >= 20 ? `Heavy rain ${rain}mm` : null,
          wind >= 50 ? `Strong wind ${wind}km/h` : null,
        ].filter(Boolean);
        out.push({
          id: `om_${loc.id}_${d.time[i]}`,
          domain: 'weather',
          title: `${loc.label}: ${flags.length ? flags.join(', ') : `Daily ${tmax}°C / ${wind} km/h`}`,
          summary: `Open-Meteo daily telemetry for ${loc.label} (${d.time[i]}): Max ${tmax}°C, Precip ${rain}mm, Wind ${wind}km/h.`,
          date: String(d.time[i]),
          lat: loc.lat,
          lon: loc.lon,
          locationLabel: loc.label,
          sourceName: 'Open-Meteo',
          url: `https://open-meteo.com/en/docs#latitude=${loc.lat}&longitude=${loc.lon}`,
          metricValue: `${tmax}°C / ${rain}mm`,
          createdAt: new Date().toISOString(),
        });
      }
    }
  }
  return out;
}

export function buildCrossDomainBriefing(state: CrossDomainState): string {
  const m = computeCrossDomainMetrics(state.links);
  const lines = [
    '# ASCENT Cross-Domain Intelligence Briefing',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Window: ±${state.windowDays} days · Max Spatial Separation: ${state.maxDistanceKm} km`,
    `Findings: ${state.findings.length} · Candidate Overlaps: ${state.links.length}`,
    '',
    '## Epistemic Rule',
    CO_OCCURRENCE_CAUTION,
    '',
    '## Review Precision & Utility',
    `- Reviewed links: ${m.reviewed}/${m.total}`,
    `- Useful: ${m.useful} · Coincidence: ${m.coincidence} · Useless/Disproved: ${m.useless}`,
    `- Documented relationships: ${m.documented}`,
    `- Precision: ${m.precisionPct != null ? m.precisionPct + '%' : 'N/A'} (${m.verdict})`,
    '',
  ];
  if (state.baseline) {
    lines.push(
      '## Random-Date Monte Carlo Baseline',
      `- Runs: ${state.baseline.runs} (Seed ${state.baseline.seed})`,
      `- Observed overlaps: ${state.baseline.observedLinks} · Random mean: ${state.baseline.randomMean} · Random max: ${state.baseline.randomMax}`,
      `- Verdict: ${state.baseline.verdict}`,
      ''
    );
  }
  lines.push('## Candidate Overlaps');
  if (!state.links.length) {
    lines.push('- No cross-domain overlaps match current time/distance thresholds.');
  } else {
    for (const l of state.links.slice(0, 40)) {
      lines.push(
        `- [${l.cls.toUpperCase()} · ${l.verdict}] (${l.aDomain}) "${l.aTitle}" ↔ (${l.bDomain}) "${l.bTitle}" — ${l.daysApart}d apart${
          l.distanceKm != null ? `, ${l.distanceKm} km` : ''
        }. ${l.caution}${l.reason ? ` Note: ${l.reason}` : ''}`
      );
    }
  }
  return lines.join('\n');
}

export function exportCrossDomainArchive(state: CrossDomainState) {
  return {
    schema: 'scavenger-cross-domain',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    config: {
      windowDays: state.windowDays,
      maxDistanceKm: state.maxDistanceKm,
    },
    findings: state.findings,
    links: state.links,
    baseline: state.baseline,
  };
}

export function mergeCrossDomainArchive(
  current: CrossDomainState,
  raw: unknown
): { state: CrossDomainState; addedFindings: number; mergedLinks: number } {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Archive must be a valid JSON object.');
  }
  const obj = raw as any;
  if (obj.schema !== 'scavenger-cross-domain') {
    throw new Error('Invalid archive schema: expected "scavenger-cross-domain".');
  }
  if (!Array.isArray(obj.findings)) {
    throw new Error('Invalid archive: missing findings array.');
  }

  const existingIds = new Set(current.findings.map((f) => f.id));
  const nextFindings = [...current.findings];
  let addedFindings = 0;

  for (const item of obj.findings) {
    if (!item || typeof item !== 'object' || !item.id || !item.title || !item.domain || !item.date) {
      continue;
    }
    if (!existingIds.has(String(item.id))) {
      existingIds.add(String(item.id));
      nextFindings.push(item as CrossDomainFinding);
      addedFindings++;
    }
  }

  const prevLinkMap = new Map(current.links.map((l) => [l.id, l]));
  let mergedLinks = 0;
  if (Array.isArray(obj.links)) {
    for (const l of obj.links) {
      if (l?.id && !prevLinkMap.has(String(l.id))) {
        prevLinkMap.set(String(l.id), l as CrossDomainLink);
        mergedLinks++;
      }
    }
  }

  const nextState: CrossDomainState = {
    windowDays: Number(obj.config?.windowDays ?? current.windowDays) || current.windowDays,
    maxDistanceKm: Number(obj.config?.maxDistanceKm ?? current.maxDistanceKm) || current.maxDistanceKm,
    findings: nextFindings,
    links: Array.from(prevLinkMap.values()),
    baseline: obj.baseline ?? current.baseline,
    lastUpdatedAt: new Date().toISOString(),
  };
  nextState.links = computeCrossDomainLinks(nextState);
  return { state: nextState, addedFindings, mergedLinks };
}

export function runCrossDomainSelfTests(): {
  passed: number;
  failed: number;
  details: string[];
} {
  const details: string[] = [];
  let passed = 0;
  let failed = 0;
  const assert = (cond: boolean, label: string) => {
    if (cond) {
      passed++;
      details.push(`PASS: ${label}`);
    } else {
      failed++;
      details.push(`FAIL: ${label}`);
    }
  };

  const dKm = Math.round(haversineKm(35.6762, 139.6503, 35.6762, 139.6503));
  assert(dKm === 0, 'Haversine zero distance');

  const st: CrossDomainState = {
    windowDays: 7,
    maxDistanceKm: 250,
    findings: [
      {
        id: 'f1',
        domain: 'weather',
        title: 'Typhoon warning coastal bay',
        summary: 'Wind exceedance 85 km/h',
        date: '2026-08-01',
        lat: 35.68,
        lon: 139.69,
        sourceName: 'Open-Meteo',
        url: 'https://open-meteo.com/',
        createdAt: '2026-08-01T00:00:00Z',
      },
      {
        id: 'f2',
        domain: 'environmental',
        title: 'M5.1 Offshore quake',
        summary: 'Seismic report',
        date: '2026-08-03',
        lat: 35.72,
        lon: 139.75,
        sourceName: 'USGS',
        url: 'https://earthquake.usgs.gov/',
        createdAt: '2026-08-03T00:00:00Z',
      },
      {
        id: 'f3',
        domain: 'weather',
        title: 'Same domain excluded',
        summary: 'Wind exceedance',
        date: '2026-08-02',
        lat: 35.68,
        lon: 139.7,
        sourceName: 'Open-Meteo',
        url: 'https://open-meteo.com/',
        createdAt: '2026-08-02T00:00:00Z',
      },
    ],
    links: [],
    baseline: null,
    lastUpdatedAt: new Date().toISOString(),
  };

  const links = computeCrossDomainLinks(st);
  assert(links.length === 2, 'Cross-domain skips same-domain pair (f1 vs f3) and matches diff-domain pairs');
  assert(links[0].cls === 'co_occurrence', 'Default link class is co_occurrence (non-causal)');

  let threwOnShortQuote = false;
  try {
    setCrossDomainLinkClass(links[0], {
      cls: 'documented_relationship',
      supportingQuote: 'too short',
      supportingUrl: 'https://example.com',
    });
  } catch {
    threwOnShortQuote = true;
  }
  assert(threwOnShortQuote, 'Blocks documented_relationship without >=25 char quote');

  const upgraded = setCrossDomainLinkClass(links[0], {
    cls: 'documented_relationship',
    verdict: 'useful',
    supportingQuote:
      'Port authority circular cited both coastal storm surge and seismic inspection on 2026-08-03.',
    supportingUrl: 'https://example.org/port-circular',
  });
  assert(upgraded.cls === 'documented_relationship', 'Upgrades link when valid quote & URL supplied');

  const mc1 = runXdMonteCarloBaseline({ ...st, links }, 50, 99);
  const mc2 = runXdMonteCarloBaseline({ ...st, links }, 50, 99);
  assert(mc1.randomMean === mc2.randomMean, 'Seeded Monte Carlo baseline is deterministic');

  const polyRes = parseEonetEvents({
    events: [
      {
        id: 'EONET_1',
        title: 'Wildfire Polygon',
        geometry: [
          {
            type: 'Polygon',
            coordinates: [
              [
                [10, 20],
                [12, 22],
              ],
            ],
            date: '2026-08-05T00:00:00Z',
          },
        ],
      },
    ],
  });
  assert(polyRes.length === 1 && polyRes[0].lat === 21 && polyRes[0].lon === 11, 'EONET Polygon centroid parser');

  const archived = exportCrossDomainArchive({ ...st, links: [upgraded] });
  const merged = mergeCrossDomainArchive(createDefaultCrossDomainState(), archived);
  assert(merged.addedFindings === 3, 'Archive import restores all unique findings');

  let threwBadArchive = false;
  try {
    mergeCrossDomainArchive(st, { schema: 'wrong' });
  } catch {
    threwBadArchive = true;
  }
  assert(threwBadArchive, 'Archive import rejects wrong schema');

  return { passed, failed, details };
}
