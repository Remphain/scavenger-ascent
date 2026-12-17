import crypto from 'node:crypto';
import type {
  AscentEcosystemState,
  CapabilityStatus,
  GlobalIntelItem,
  GlobalIntelSector,
} from '../src/types/ascent.ts';
import { appendAscentAudit, upsertAscentAlert } from './ascentCore.ts';

function clusterKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .slice(0, 6)
    .join('_');
}

function hashId(prefix: string, seed: string): string {
  return `${prefix}_${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 10)}`;
}

function cleanXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifySector(text: string): GlobalIntelSector {
  const t = text.toLowerCase();
  if (/cve-|ransomware|cyber|vulnerability|breach|malware|zero-day|cisa/.test(t)) return 'cybersecurity';
  if (/central bank|interest rate|inflation|gdp|imf|federal reserve|sarb|treasury|stock|gold|oil|economy/.test(t)) return 'economics_finance';
  if (/climate|emission|wildfire|pollution|drought|water|biodiversity|ocean|carbon/.test(t)) return 'environment';
  if (/earthquake|tsunami|aviation|maritime|shipping|outage|grid|health|who |emergency|transport/.test(t)) return 'public_safety_infrastructure';
  if (/ai |artificial intelligence|space|nasa|quantum|research|study|science|biotech|satellite/.test(t)) return 'science_technology';
  return 'politics_governance';
}

export async function refreshGlobalIntelligence(
  state: AscentEcosystemState,
  focusQuery = ''
): Promise<{
  items: GlobalIntelItem[];
  adaptersStatus: AscentEcosystemState['globalAdaptersStatus'];
}> {
  const now = new Date().toISOString();
  const collected: GlobalIntelItem[] = [];
  const adaptersStatus: AscentEcosystemState['globalAdaptersStatus'] = [];

  if (!state.permissions.allowGlobalFeedPolling) {
    return {
      items: state.globalIntel,
      adaptersStatus: [
        {
          adapter: 'Global Intelligence Polling',
          status: 'awaiting_integration',
          detail: 'Polling paused by user permission setting.',
          checkedAt: now,
        },
      ],
    };
  }

  const guardianKey = (process.env.GUARDIAN_API_KEY || '').trim();

  await Promise.allSettled([
    // 1. CISA Known Exploited Vulnerabilities (Cybersecurity)
    (async () => {
      try {
        const res = await fetch('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', {
          headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' },
          signal: AbortSignal.timeout(9000),
        });
        if (!res.ok) throw new Error(`CISA HTTP ${res.status}`);
        const json: any = await res.json();
        const vulns = Array.isArray(json?.vulnerabilities) ? json.vulnerabilities.slice(-8).reverse() : [];
        for (const v of vulns) {
          const title = `${v.cveID}: ${v.vendorProject || ''} ${v.product || ''} — ${v.vulnerabilityName || ''}`.trim();
          collected.push({
            id: hashId('cisa', v.cveID || title),
            sector: 'cybersecurity',
            title,
            summary: String(v.shortDescription || v.requiredAction || '').slice(0, 420),
            url: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(v.cveID || '')}`,
            publisher: 'CISA Known Exploited Vulnerabilities Catalog',
            issuingAuthority: 'U.S. Cybersecurity & Infrastructure Security Agency',
            publishedAt: String(v.dateAdded || now),
            retrievedAt: now,
            sourceProvenance: 'Official Primary Security Advisory Catalog',
            reliabilityNote: 'Primary U.S. federal advisory; verify patch applicability to specific infrastructure.',
            verificationStatus: 'official_primary',
            originClusterKey: clusterKey(title),
            isFactualObservation: true,
          });
          if (/ransomware/i.test(String(v.knownRansomwareCampaignUse || ''))) {
            upsertAscentAlert(state, {
              category: 'high',
              module: 'global',
              dedupeKey: `cisa_${v.cveID}`,
              expiresAt: new Date(Date.now() + 48 * 3600_000).toISOString(),
              whatHappened: title,
              whereHappened: 'Global Digital / Enterprise Infrastructure',
              whenHappened: String(v.dateAdded || now),
              source: 'CISA KEV Catalog',
              reliabilityNote: 'Official federal cybersecurity exploitation catalog.',
              relevanceNote: 'Known ransomware campaign vector.',
              knownAndUnknown: `Required remediation due ${v.dueDate || 'ASAP'}. Exposure on local devices depends on deployed stack.`,
              expectedDuration: 'Ongoing until patched',
              officialRecommendations: String(v.requiredAction || 'Apply vendor mitigations immediately.'),
            });
          }
        }
        adaptersStatus.push({
          adapter: 'CISA Cybersecurity Advisories (KEV)',
          status: 'complete',
          detail: `Retrieved ${vulns.length} active KEV advisory record(s).`,
          checkedAt: now,
        });
      } catch (err: any) {
        adaptersStatus.push({
          adapter: 'CISA Cybersecurity Advisories (KEV)',
          status: 'awaiting_external_service',
          detail: err?.message || String(err),
          checkedAt: now,
        });
      }
    })(),

    // 2. Public Reputable Wire & Broadcast RSS (BBC World, UN News, NPR, DW, Daily Maverick / SA Business where reachable)
    (async () => {
      const feeds = [
        { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', auth: 'BBC News' },
        { name: 'UN News', url: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml', auth: 'United Nations' },
        { name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', auth: 'NPR' },
        { name: 'Deutsche Welle', url: 'https://rss.dw.com/xml/rss-en-all', auth: 'DW' },
      ];
      let totalWire = 0;
      const errors: string[] = [];
      await Promise.allSettled(
        feeds.map(async (f) => {
          try {
            const res = await fetch(f.url, { headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' }, signal: AbortSignal.timeout(8000) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const xml = await res.text();
            const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
            for (const rawItem of items.slice(0, 5)) {
              const title = cleanXml((rawItem.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
              const link = cleanXml((rawItem.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '');
              const desc = cleanXml((rawItem.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || '');
              const pub = cleanXml((rawItem.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
              if (!title) continue;
              if (focusQuery && !`${title} ${desc}`.toLowerCase().includes(focusQuery.toLowerCase())) continue;
              totalWire++;
              collected.push({
                id: hashId('rss', link || title),
                sector: classifySector(`${title} ${desc}`),
                title,
                summary: desc.slice(0, 380) || title,
                url: link,
                publisher: f.name,
                issuingAuthority: f.auth,
                publishedAt: pub && Number.isFinite(Date.parse(pub)) ? new Date(pub).toISOString() : now,
                retrievedAt: now,
                sourceProvenance: 'Public Broadcaster / Institutional Dispatch RSS',
                reliabilityNote: 'Reputable outlet; requires primary confirmation for contested factual claims.',
                verificationStatus: 'unverified',
                originClusterKey: clusterKey(title),
                isFactualObservation: false,
              });
            }
          } catch (e: any) {
            errors.push(`${f.name}: ${e?.message || String(e)}`);
          }
        })
      );
      adaptersStatus.push({
        adapter: 'BBC · UN News · NPR · DW',
        status: totalWire > 0 ? 'complete' : 'awaiting_external_service',
        detail: totalWire > 0 ? `Ingested ${totalWire} dispatches.${errors.length ? ` Partial errors: ${errors.join('; ')}` : ''}` : errors.join('; ') || 'No matching items.',
        checkedAt: now,
      });
    })(),

    // 3. GDELT Global News Index
    (async () => {
      try {
        const q = focusQuery.trim() || 'central bank OR cybersecurity OR climate OR governance';
        const res = await fetch(
          `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&maxrecords=8&sort=HybridRel&format=json`,
          { headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' }, signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) throw new Error(`GDELT HTTP ${res.status}`);
        const json: any = await res.json();
        const arts = Array.isArray(json?.articles) ? json.articles : [];
        for (const a of arts.slice(0, 8)) {
          const title = String(a.title || '').trim();
          const url = String(a.url || '').trim();
          const domain = String(a.domain || 'gdelt');
          if (!title || !url) continue;
          collected.push({
            id: hashId('gdelt', url),
            sector: classifySector(title),
            title,
            summary: `Indexed via GDELT from ${domain}.`,
            url,
            publisher: domain,
            issuingAuthority: domain,
            publishedAt: now,
            retrievedAt: now,
            sourceProvenance: 'GDELT v2 Global Article Index',
            reliabilityNote: 'Aggregated media index; verify domain authority and original documents before citing.',
            verificationStatus: 'unverified',
            originClusterKey: clusterKey(title),
            isFactualObservation: false,
          });
        }
        adaptersStatus.push({
          adapter: 'GDELT v2 Index',
          status: 'complete',
          detail: `Indexed ${arts.length} record(s).`,
          checkedAt: now,
        });
      } catch (err: any) {
        adaptersStatus.push({
          adapter: 'GDELT v2 Index',
          status: 'awaiting_external_service',
          detail: err?.message || String(err),
          checkedAt: now,
        });
      }
    })(),

    // 4. The Guardian Open Platform (Strictly accounts for API-key requirement)
    (async () => {
      if (!guardianKey) {
        adaptersStatus.push({
          adapter: 'The Guardian Open Platform',
          status: 'awaiting_api_credentials',
          detail: 'GUARDIAN_API_KEY not configured in Server Secrets. Full-text Guardian retrieval paused cleanly without mock data.',
          checkedAt: now,
        });
        return;
      }
      try {
        const q = focusQuery.trim() || 'economy OR climate OR security OR policy';
        const res = await fetch(
          `https://content.guardianapis.com/search?q=${encodeURIComponent(q)}&page-size=5&show-fields=headline,trailText,bodyText&api-key=${encodeURIComponent(guardianKey)}`,
          { headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' }, signal: AbortSignal.timeout(9000) }
        );
        if (!res.ok) throw new Error(`Guardian API HTTP ${res.status}`);
        const json: any = await res.json();
        const results = Array.isArray(json?.response?.results) ? json.response.results : [];
        for (const r of results) {
          const title = String(r.fields?.headline || r.webTitle || '').trim();
          const body = String(r.fields?.bodyText || r.fields?.trailText || '').trim();
          collected.push({
            id: hashId('guardian', r.id || r.webUrl || title),
            sector: classifySector(`${title} ${r.sectionName || ''}`),
            title,
            summary: body.slice(0, 420) || title,
            url: String(r.webUrl || ''),
            publisher: 'The Guardian',
            issuingAuthority: 'Guardian News & Media',
            publishedAt: String(r.webPublicationDate || now),
            retrievedAt: now,
            sourceProvenance: 'The Guardian Open Platform (Full-Text API)',
            reliabilityNote: 'Established journalism outlet; treat editorial framing separately from primary documents.',
            verificationStatus: 'unverified',
            originClusterKey: clusterKey(title),
            isFactualObservation: false,
          });
        }
        adaptersStatus.push({
          adapter: 'The Guardian Open Platform',
          status: 'complete',
          detail: `Retrieved ${results.length} full-text article(s).`,
          checkedAt: now,
        });
      } catch (err: any) {
        adaptersStatus.push({
          adapter: 'The Guardian Open Platform',
          status: 'failed_testing',
          detail: `Guardian API error: ${err?.message || String(err)}`,
          checkedAt: now,
        });
      }
    })(),

    // 5. OpenAlex Research Publications (Science & Technology)
    (async () => {
      try {
        const q = focusQuery.trim() || 'artificial intelligence climate hydrology verification';
        const res = await fetch(`https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=4`, {
          headers: { 'User-Agent': 'SCAVENGER-ASCENT/1.0' },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`OpenAlex HTTP ${res.status}`);
        const json: any = await res.json();
        const works = Array.isArray(json?.results) ? json.results : [];
        for (const w of works) {
          const title = String(w.title || '').trim();
          if (!title) continue;
          collected.push({
            id: hashId('oa', w.id || title),
            sector: 'science_technology',
            title,
            summary: `Published ${w.publication_year || ''} · ${w.primary_location?.source?.display_name || 'Scholarly Journal'} · Citations: ${w.cited_by_count ?? 0}`,
            url: String(w.doi || w.id || ''),
            publisher: String(w.primary_location?.source?.display_name || 'OpenAlex'),
            issuingAuthority: 'OpenAlex Scholarly Index',
            publishedAt: String(w.publication_year || now.slice(0, 4)),
            retrievedAt: now,
            sourceProvenance: 'Peer-Reviewed / Academic Index',
            reliabilityNote: 'Verify whether preprint or peer-reviewed primary research.',
            verificationStatus: 'corroborated',
            originClusterKey: clusterKey(title),
            isFactualObservation: true,
          });
        }
        adaptersStatus.push({
          adapter: 'OpenAlex Science & Research',
          status: 'complete',
          detail: `Retrieved ${works.length} academic work(s).`,
          checkedAt: now,
        });
      } catch (err: any) {
        adaptersStatus.push({
          adapter: 'OpenAlex Science & Research',
          status: 'awaiting_external_service',
          detail: err?.message || String(err),
          checkedAt: now,
        });
      }
    })(),
  ]);

  // Deduplicate by id while keeping originClusterKey intact for syndication warnings
  const byId = new Map<string, GlobalIntelItem>();
  for (const item of [...collected, ...state.globalIntel]) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  state.globalIntel = Array.from(byId.values())
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 120);

  // Preserve status entries in state
  state.globalAdaptersStatus = adaptersStatus as Array<{ adapter: string; status: CapabilityStatus; detail: string; checkedAt: string }>;
  appendAscentAudit(
    state,
    'global_monitor',
    `Global sweep gathered ${collected.length} item(s) across ${adaptersStatus.filter((a) => a.status === 'complete').length}/${adaptersStatus.length} active adapters.`
  );
  return { items: state.globalIntel, adaptersStatus: state.globalAdaptersStatus };
}
