import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { GoogleGenAI } from '@google/genai';
import type {
  InvestigationCase,
  RetrievalDepth,
  SourceCategory,
  SourceDoc,
} from '../src/types/investigation.ts';
import { classifyOriginClusters, computePubKey, norm } from '../src/lib/scav.ts';
import { routeAiCall } from './aiRouter.ts';

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'cases');

function sanitizeCaseId(caseId: string): string {
  const clean = String(caseId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) {
    throw new Error('Invalid investigation case identifier.');
  }
  return clean;
}

function resolveVaultFile(caseId: string): string {
  const clean = sanitizeCaseId(caseId);
  const target = path.resolve(DATA_ROOT, `${clean}.json`);
  if (!target.startsWith(DATA_ROOT + path.sep)) {
    throw new Error('Invalid vault storage path.');
  }
  return target;
}

export async function ensureVaultDir(): Promise<void> {
  await fs.mkdir(DATA_ROOT, { recursive: true });
}

export async function saveCaseToVault(data: InvestigationCase): Promise<void> {
  await ensureVaultDir();
  const filePath = resolveVaultFile(data.id);
  const tmpPath = `${filePath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

export async function loadCaseFromVault(caseId: string): Promise<InvestigationCase | null> {
  try {
    const filePath = resolveVaultFile(caseId);
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as InvestigationCase;
  } catch {
    return null;
  }
}

export async function listVaultCases(): Promise<InvestigationCase[]> {
  try {
    await ensureVaultDir();
    const entries = await fs.readdir(DATA_ROOT);
    const cases: InvestigationCase[] = [];
    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue;
      const fullPath = path.resolve(DATA_ROOT, entry);
      if (!fullPath.startsWith(DATA_ROOT + path.sep)) continue;
      try {
        const raw = await fs.readFile(fullPath, 'utf8');
        const parsed = JSON.parse(raw) as InvestigationCase;
        if (parsed && parsed.id) cases.push(parsed);
      } catch {
        // Ignore malformed files
      }
    }
    return cases;
  } catch {
    return [];
  }
}

export async function deleteCaseFromVault(caseId: string): Promise<void> {
  try {
    const filePath = resolveVaultFile(caseId);
    await fs.unlink(filePath);
  } catch {
    // Ignore missing file
  }
}

export function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, aStr, bStr] = ipv4Match;
    const a = Number(aStr);
    const b = Number(bStr);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) {
    return true;
  }
  return false;
}

export function assertSafeExternalUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are permitted.');
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new Error('Private, loopback, or link-local hosts are not permitted.');
  }
  return parsed;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(?:p|div|li|br|h[1-6]|tr|blockquote)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

function extractTitleFromHtml(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? stripHtmlToText(m[1]).slice(0, 200) : '';
}

export async function fetchSafeExternalText(
  rawUrl: string,
  maxChars = 9000
): Promise<{ title: string; text: string; url: string }> {
  const parsed = assertSafeExternalUrl(rawUrl);
  const res = await fetch(parsed.toString(), {
    headers: {
      'User-Agent': 'SCAV-Ledger-Investigative-Research/1.0',
      Accept: 'text/html,application/xhtml+xml,text/plain,application/json',
    },
    signal: AbortSignal.timeout(9000),
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${parsed.hostname}`);
  }
  const finalUrl = res.url || parsed.toString();
  assertSafeExternalUrl(finalUrl);

  const contentType = res.headers.get('content-type') || '';
  const body = await res.text();
  const capped = body.slice(0, 800_000);
  if (contentType.includes('application/json')) {
    return {
      title: parsed.hostname,
      text: capped.slice(0, maxChars),
      url: finalUrl,
    };
  }
  const title = extractTitleFromHtml(capped) || parsed.hostname;
  const text = stripHtmlToText(capped).slice(0, maxChars);
  return { title, text, url: finalUrl };
}

function buildSourceDoc(input: {
  id: string;
  title: string;
  url: string;
  doi?: string;
  date?: string;
  text: string;
  ret: RetrievalDepth;
  root: string;
  provider: string;
  category: SourceCategory;
}): SourceDoc {
  const now = new Date().toISOString();
  const cleanText = input.text.trim();
  return {
    ...input,
    title: input.title.trim() || 'Untitled source',
    text: cleanText,
    pubKey: computePubKey({
      doi: input.doi,
      url: input.url,
      title: input.title,
      date: input.date,
    }),
    sha256: sha256Hex(cleanText || input.title),
    ingestedAt: now,
    extracted: false,
  };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<any> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'SCAV-Ledger-Investigative-Research/1.0' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'about', 'what',
  'when', 'where', 'which', 'who', 'how', 'does', 'were', 'was', 'are', 'have',
  'has', 'been', 'their', 'they', 'between', 'among', 'over', 'under', 'than',
]);

function extractSearchTerms(query: string): string[] {
  return norm(query)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    .slice(0, 8);
}

function decodeXmlEntities(s: string): string {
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

async function fetchImpartialRssFeeds(query: string): Promise<SourceDoc[]> {
  const feeds = [
    { name: 'BBC World News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', root: 'bbc.co.uk' },
    { name: 'NPR News', url: 'https://feeds.npr.org/1001/rss.xml', root: 'npr.org' },
    { name: 'UN News', url: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml', root: 'news.un.org' },
    { name: 'Deutsche Welle', url: 'https://rss.dw.com/xml/rss-en-all', root: 'dw.com' },
  ];
  const terms = extractSearchTerms(query);
  if (!terms.length) return [];

  const docs: SourceDoc[] = [];
  await Promise.all(
    feeds.map(async (feed) => {
      try {
        const res = await fetch(feed.url, {
          headers: { 'User-Agent': 'SCAV-Ledger-Investigative-Research/1.0' },
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) return;
        const xml = await res.text();
        const itemRegex = /<item[\s\S]*?<\/item>/gi;
        const items = xml.match(itemRegex) || [];
        let matched = 0;
        for (const item of items) {
          if (matched >= 2) break;
          const title = decodeXmlEntities((item.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
          const link = decodeXmlEntities((item.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '');
          const desc = decodeXmlEntities((item.match(/<description[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || '');
          const pubDate = decodeXmlEntities((item.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
          const hay = norm(`${title} ${desc}`);
          const hits = terms.filter((t) => hay.includes(t));
          if (hits.length >= Math.min(2, terms.length)) {
            matched++;
            let fullText = `${title}. ${desc}`;
            let ret: RetrievalDepth = desc.length > 140 ? 'snippet' : 'headline';
            if (link && isSafeHttp(link)) {
              try {
                const fetched = await fetchSafeExternalText(link, 5000);
                if (fetched.text.length > fullText.length) {
                  fullText = fetched.text;
                  ret = 'full';
                }
              } catch {
                // Keep RSS snippet
              }
            }
            const parsedDate = pubDate ? new Date(pubDate) : null;
            const isoDate =
              parsedDate && !Number.isNaN(parsedDate.getTime())
                ? parsedDate.toISOString().slice(0, 10)
                : '';
            docs.push(
              buildSourceDoc({
                id: 'rss_' + sha256Hex(link || title).slice(0, 10),
                title,
                url: link,
                date: isoDate,
                text: fullText,
                ret,
                root: feed.root,
                provider: feed.name,
                category: 'public_broadcaster',
              })
            );
          }
        }
      } catch {
        // Individual feed failures are tolerated
      }
    })
  );
  return docs;
}

export async function fetchGuardianArticles(query: string): Promise<SourceDoc[]> {
  const apiKey = (process.env.GUARDIAN_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GUARDIAN_API_KEY not configured in server secrets (full-text Guardian adapter awaiting credentials).');
  }
  const terms = extractSearchTerms(query).slice(0, 6).join(' ') || query;
  const url =
    'https://content.guardianapis.com/search?q=' +
    encodeURIComponent(terms) +
    '&page-size=4&show-fields=headline,trailText,bodyText&api-key=' +
    encodeURIComponent(apiKey);
  const data = await fetchJsonWithTimeout(url, 8000);
  const results = Array.isArray(data?.response?.results) ? data.response.results : [];
  const docs: SourceDoc[] = [];
  for (const r of results) {
    const title = String(r.fields?.headline || r.webTitle || 'The Guardian Report').trim();
    const bodyText = String(r.fields?.bodyText || '').trim();
    const trail = stripHtmlToText(String(r.fields?.trailText || ''));
    const text = bodyText || trail || title;
    const ret: RetrievalDepth = bodyText.length > 300 ? 'full' : trail.length > 60 ? 'snippet' : 'headline';
    docs.push(
      buildSourceDoc({
        id: 'guard_' + sha256Hex(String(r.webUrl || r.id || title)).slice(0, 10),
        title,
        url: String(r.webUrl || ''),
        date: String(r.webPublicationDate || '').slice(0, 10),
        text: text.slice(0, 8500),
        ret,
        root: 'theguardian.com',
        provider: 'The Guardian Open Platform',
        category: 'media_reporting',
      })
    );
  }
  return docs;
}

function isSafeHttp(url: string): boolean {
  try {
    assertSafeExternalUrl(url);
    return true;
  } catch {
    return false;
  }
}

async function fetchGdeltArticles(query: string): Promise<SourceDoc[]> {
  const terms = extractSearchTerms(query).slice(0, 5);
  const gdeltQuery = terms.length ? terms.join(' ') : query;
  const url =
    'https://api.gdeltproject.org/api/v2/doc/doc?query=' +
    encodeURIComponent(gdeltQuery) +
    '&mode=ArtList&maxrecords=6&sort=HybridRel&format=json';
  const data = await fetchJsonWithTimeout(url, 8000);
  const articles = Array.isArray(data?.articles) ? data.articles : [];
  const docs: SourceDoc[] = [];

  for (const art of articles.slice(0, 4)) {
    const artUrl = String(art.url || '');
    const title = String(art.title || '');
    const domain = String(art.domain || 'gdelt');
    const seenDate = String(art.seendate || '').replace(
      /^(\d{4})(\d{2})(\d{2}).*$/,
      '$1-$2-$3'
    );
    let text = `${title}. Published by ${domain}${seenDate ? ` on ${seenDate}` : ''}.`;
    let ret: RetrievalDepth = 'headline';

    if (artUrl && isSafeHttp(artUrl)) {
      try {
        const fetched = await fetchSafeExternalText(artUrl, 5500);
        if (fetched.text.length > 200) {
          text = fetched.text;
          ret = 'full';
        }
      } catch {
        // Retain metadata record if target site blocks automated scraping
      }
    }

    docs.push(
      buildSourceDoc({
        id: 'gdelt_' + sha256Hex(artUrl || title).slice(0, 10),
        title,
        url: artUrl,
        date: seenDate,
        text,
        ret,
        root: domain,
        provider: domain,
        category: 'media_reporting',
      })
    );
  }
  return docs;
}

async function fetchWikipedia(query: string): Promise<SourceDoc[]> {
  const terms = extractSearchTerms(query).slice(0, 6).join(' ') || query;
  const j = await fetchJsonWithTimeout(
    'https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=' +
      encodeURIComponent(terms) +
      '&gsrlimit=3&prop=extracts&explaintext=1&exlimit=max&exchars=6000&format=json&origin=*'
  );
  const out: SourceDoc[] = [];
  for (const p of Object.values(j?.query?.pages || {}) as any[]) {
    out.push(
      buildSourceDoc({
        id: 'wiki_' + p.pageid,
        title: p.title || 'Wikipedia Article',
        url: 'https://en.wikipedia.org/?curid=' + p.pageid,
        text: p.extract || '',
        ret: p.extract ? 'full' : 'headline',
        root: 'wikipedia.org',
        provider: 'Wikipedia',
        category: 'academic',
      })
    );
  }
  return out;
}

async function fetchOpenAlex(query: string): Promise<SourceDoc[]> {
  const terms = extractSearchTerms(query).slice(0, 6).join(' ') || query;
  const j = await fetchJsonWithTimeout(
    'https://api.openalex.org/works?search=' + encodeURIComponent(terms) + '&per-page=3'
  );
  const out: SourceDoc[] = [];
  for (const w of j?.results || []) {
    const ix = w.abstract_inverted_index || {};
    const words: string[] = [];
    for (const [word, positions] of Object.entries(ix)) {
      for (const pos of positions as number[]) {
        words[pos] = word;
      }
    }
    const abstract = words.filter(Boolean).join(' ');
    out.push(
      buildSourceDoc({
        id: 'oa_' + String(w.id || '').split('/').pop(),
        title: w.title || 'OpenAlex Work',
        url: w.doi || w.id || '',
        doi: w.doi || '',
        date: String(w.publication_year || ''),
        text: `${w.title || ''}. ${abstract}`.trim(),
        ret: abstract ? 'abstract' : 'headline',
        root: w.primary_location?.source?.display_name || 'OpenAlex',
        provider: w.primary_location?.source?.display_name || 'OpenAlex',
        category: 'academic',
      })
    );
  }
  return out;
}

async function fetchCrossref(query: string): Promise<SourceDoc[]> {
  const terms = extractSearchTerms(query).slice(0, 6).join(' ') || query;
  const j = await fetchJsonWithTimeout(
    'https://api.crossref.org/works?query=' + encodeURIComponent(terms) + '&rows=3'
  );
  const out: SourceDoc[] = [];
  for (const w of j?.message?.items || []) {
    const title = Array.isArray(w.title) ? w.title[0] : w.title || 'Crossref Record';
    const abstract = String(w.abstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const dateParts = w.published?.['date-parts']?.[0] || [];
    out.push(
      buildSourceDoc({
        id: 'cr_' + sha256Hex(w.DOI || title).slice(0, 10),
        title,
        url: w.URL || '',
        doi: w.DOI || '',
        date: dateParts.join('-'),
        text: `${title}. ${abstract}`.trim(),
        ret: abstract ? 'abstract' : 'headline',
        root: w.publisher || 'Crossref',
        provider: w.publisher || 'Crossref',
        category: 'academic',
      })
    );
  }
  return out;
}

async function fetchFederalRegister(query: string): Promise<SourceDoc[]> {
  const terms = extractSearchTerms(query).slice(0, 5).join(' ') || query;
  const j = await fetchJsonWithTimeout(
    'https://www.federalregister.gov/api/v1/documents.json?conditions[term]=' +
      encodeURIComponent(terms) +
      '&per_page=4'
  );
  const out: SourceDoc[] = [];
  for (const doc of j?.results || []) {
    const agencies = (doc.agencies || []).map((a: any) => a.name).filter(Boolean).join(', ');
    out.push(
      buildSourceDoc({
        id: 'fr_' + (doc.document_number || sha256Hex(doc.title || '').slice(0, 10)),
        title: doc.title || 'Federal Register Document',
        url: doc.html_url || '',
        date: doc.publication_date || '',
        text: `${doc.title || ''}. Type: ${doc.type || 'Notice'}. Agencies: ${agencies || 'Not listed'}. ${doc.abstract || ''}`.trim(),
        ret: doc.abstract ? 'abstract' : 'headline',
        root: 'federalregister.gov',
        provider: 'U.S. Federal Register',
        category: 'primary_record',
      })
    );
  }
  return out;
}

async function fetchPrimaryRecords(query: string): Promise<{ docs: SourceDoc[]; errors: string[] }> {
  const out: SourceDoc[] = [];
  const errors: string[] = [];
  const cleanName = query.trim();

  const tasks = [
    async () => {
      const docs = await fetchFederalRegister(cleanName);
      out.push(...docs);
    },
    async () => {
      const key = process.env.FEC_API_KEY || 'DEMO_KEY';
      const j = await fetchJsonWithTimeout(
        'https://api.open.fec.gov/v1/schedules/schedule_a/?contributor_name=' +
          encodeURIComponent(cleanName) +
          '&per_page=5&sort=-contribution_receipt_date&api_key=' +
          encodeURIComponent(key)
      );
      for (const r of j?.results || []) {
        const amt = r.contribution_receipt_amount;
        const cn = r.committee?.name || r.committee_name;
        if (!r.contributor_name || !cn || amt == null) continue;
        const dt = String(r.contribution_receipt_date || '').slice(0, 10);
        out.push(
          buildSourceDoc({
            id: 'fec_' + (r.sub_id || sha256Hex(`${r.contributor_name}${cn}${dt}`).slice(0, 10)),
            title: `FEC Schedule A: ${r.contributor_name} to ${cn}`,
            url:
              r.pdf_url ||
              `https://www.fec.gov/data/receipts/individual-contributions/?contributor_name=${encodeURIComponent(cleanName)}`,
            date: dt,
            text: `${r.contributor_name} contributed $${amt} to ${cn}${dt ? ` on ${dt}` : ''}.`,
            ret: 'full',
            root: 'fec.gov',
            provider: 'Federal Election Commission',
            category: 'primary_record',
          })
        );
      }
    },
    async () => {
      const [j1, j2] = await Promise.all([
        fetchJsonWithTimeout(
          'https://lda.senate.gov/api/v1/filings/?client_name=' +
            encodeURIComponent(cleanName) +
            '&page_size=5'
        ),
        fetchJsonWithTimeout(
          'https://lda.senate.gov/api/v1/filings/?registrant_name=' +
            encodeURIComponent(cleanName) +
            '&page_size=5'
        ),
      ]);
      for (const r of [...(j1?.results || []), ...(j2?.results || [])]) {
        const reg = r.registrant?.name;
        const cl = r.client?.name;
        if (!reg || !cl) continue;
        const issues = (r.lobbying_activities || [])
          .map((a: any) => a.general_issue_code_display)
          .filter(Boolean)
          .slice(0, 5)
          .join(', ');
        out.push(
          buildSourceDoc({
            id: 'lda_' + (r.filing_uuid || sha256Hex(`${reg}${cl}`).slice(0, 10)),
            title: `Senate LDA Filing: ${reg} for ${cl}`,
            url: r.filing_document_url || 'https://lda.senate.gov/',
            date: String(r.filing_year || ''),
            text: `${cl} is a client of lobbying registrant ${reg} in a ${r.filing_year || ''} ${r.filing_type_display || 'lobbying'} filing${issues ? ` covering ${issues}` : ''}.`,
            ret: 'full',
            root: 'lda.senate.gov',
            provider: 'U.S. Senate Lobbying Disclosure',
            category: 'primary_record',
          })
        );
      }
    },
    async () => {
      const j = await fetchJsonWithTimeout(
        'https://efile.fara.gov/api/v1/ForeignPrincipals/json/Active',
        9000
      );
      let rows = j?.ROWSET?.ROW || j?.rows || [];
      if (!Array.isArray(rows)) rows = [rows];
      const n = norm(cleanName);
      for (const r of rows
        .filter(
          (row: any) =>
            norm(row.Registrant_Name).includes(n) ||
            norm(row.Foreign_Principal || row.FP_Name).includes(n)
        )
        .slice(0, 5)) {
        const reg = r.Registrant_Name;
        const fp = r.Foreign_Principal || r.FP_Name;
        if (!reg || !fp) continue;
        out.push(
          buildSourceDoc({
            id: 'fara_' + sha256Hex(`${reg}${fp}`).slice(0, 10),
            title: `FARA Registration: ${reg} & ${fp}`,
            url: `https://efile.fara.gov/ords/fara/f?p=1235:10:::NO:RP,10:P10_REG_NUMBER:${r.Registration_Number || ''}`,
            date: String(r.FP_Registration_Date || '').slice(0, 10),
            text: `${reg} is registered under FARA with foreign principal ${fp}${r.Country_Name ? ` (${r.Country_Name})` : ''}.`,
            ret: 'full',
            root: 'efile.fara.gov',
            provider: 'DOJ FARA Registry',
            category: 'primary_record',
          })
        );
      }
    },
  ];

  await Promise.all(
    tasks.map(async (fn) => {
      try {
        await fn();
      } catch (err: any) {
        errors.push(err?.message || String(err));
      }
    })
  );

  return { docs: out, errors };
}

async function fetchGeminiGroundedSources(
  _ai: GoogleGenAI | null,
  query: string,
  scope: string
): Promise<SourceDoc[]> {
  const prompt = `You are an impartial investigative research librarian. Search for verifiable, primary, wire-service, institutional, and contrasting reporting about the research query below.
Query: ${query}
Scope: ${scope || 'Establish documented facts, dates, institutions, and opposing viewpoints without bias.'}

Return a concise, strictly factual dossier summary organized by source with publication name, date, URL, and key verbatim or closely documented facts. Cover multiple perspectives including primary institutional documents and counter-perspectives.`;

  const routed = await routeAiCall<string>({
    taskType: 'search_grounding',
    complexity: 'simple',
    prompt,
    systemInstruction:
      'You are an impartial investigative research librarian. Retrieve verifiable sources with URLs and balanced viewpoints.',
    requiresJson: false,
    requiresSearchGrounding: true,
  });

  const summaryText = routed.rawText || '';
  const chunks = (routed.groundingChunks || []) as Array<{
    web?: { uri?: string; title?: string };
  }>;

  const docs: SourceDoc[] = [];
  const seenUrls = new Set<string>();

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title || 'Grounded Web Source';
    if (!uri || seenUrls.has(uri)) continue;
    seenUrls.add(uri);

    let extractedText = '';
    let ret: RetrievalDepth = 'snippet';
    let resolvedUrl = uri;

    if (isSafeHttp(uri)) {
      try {
        const fetched = await fetchSafeExternalText(uri, 6500);
        if (fetched.text.length > 220) {
          extractedText = fetched.text;
          ret = 'full';
          resolvedUrl = fetched.url;
        }
      } catch {
        // Grounding redirect or paywall fallback
      }
    }

    if (!extractedText) {
      extractedText = `${title}. Discovered via Google Search grounding for "${query}". Grounded synthesis context:\n${summaryText.slice(0, 1800)}`;
      ret = 'snippet';
    }

    let host = 'web';
    try {
      host = new URL(resolvedUrl).hostname.replace(/^www\./, '');
    } catch {
      host = 'web';
    }

    const isWireOrOfficial =
      /reuters|apnews|bbc|npr|pbs|un\.org|gov|edu|carnegie|brookings|rand|chathamhouse|icj|sipri/.test(
        host
      );

    docs.push(
      buildSourceDoc({
        id: 'gs_' + sha256Hex(resolvedUrl).slice(0, 10),
        title,
        url: resolvedUrl,
        date: '',
        text: extractedText,
        ret,
        root: host,
        provider: host,
        category: isWireOrOfficial ? 'impartial_wire' : 'media_reporting',
      })
    );
    if (docs.length >= 6) break;
  }

  if (docs.length === 0 && summaryText.trim()) {
    docs.push(
      buildSourceDoc({
        id: 'gs_synth_' + sha256Hex(query).slice(0, 10),
        title: `Search Grounding Synthesis: ${query.slice(0, 70)}`,
        url: '',
        date: new Date().toISOString().slice(0, 10),
        text: summaryText.slice(0, 7500),
        ret: 'abstract',
        root: 'search-grounding',
        provider: 'Search Grounding Brief',
        category: 'institutional',
      })
    );
  }

  return docs;
}

export interface IngestionRunParams {
  query: string;
  scope?: string;
  adapters?: string[];
  existingDocKeys?: string[];
}

export interface IngestionRunResult {
  docs: SourceDoc[];
  retrievedCount: number;
  dedupedCount: number;
  adaptersRun: string[];
  errors: string[];
}

export async function runAutomatedIngestion(
  ai: GoogleGenAI | null,
  params: IngestionRunParams
): Promise<IngestionRunResult> {
  const query = params.query.trim();
  if (!query) {
    throw new Error('A search query or research question is required.');
  }

  const adapters = params.adapters?.length
    ? params.adapters
    : ['impartial_news', 'academic', 'primary_records'];

  const collected: SourceDoc[] = [];
  const errors: string[] = [];
  const adaptersRun: string[] = [];

  const tasks: Array<Promise<void>> = [];

  if (adapters.includes('impartial_news')) {
    adaptersRun.push('GDELT & Public Broadcasters');
    tasks.push(
      fetchImpartialRssFeeds(query)
        .then((d) => {
          collected.push(...d);
        })
        .catch((e) => {
          errors.push(`Public broadcasters: ${e?.message || String(e)}`);
        })
    );
    tasks.push(
      fetchGdeltArticles(query)
        .then((d) => {
          collected.push(...d);
        })
        .catch((e) => {
          errors.push(`GDELT News Index: ${e?.message || String(e)}`);
        })
    );
    adaptersRun.push('The Guardian Open Platform');
    tasks.push(
      fetchGuardianArticles(query)
        .then((d) => {
          collected.push(...d);
        })
        .catch((e) => {
          errors.push(`The Guardian: ${e?.message || String(e)}`);
        })
    );
    adaptersRun.push('Grounded Web Discovery');
    tasks.push(
      fetchGeminiGroundedSources(ai, query, params.scope || '')
        .then((d) => {
          collected.push(...d);
        })
        .catch((e) => {
          errors.push(`Grounded Web Discovery: ${e?.message || String(e)}`);
        })
    );
  }

  if (adapters.includes('academic')) {
    adaptersRun.push('Wikipedia · OpenAlex · Crossref');
    tasks.push(
      fetchWikipedia(query)
        .then((d) => {
          collected.push(...d);
        })
        .catch((e) => {
          errors.push(`Wikipedia: ${e?.message || String(e)}`);
        })
    );
    tasks.push(
      fetchOpenAlex(query)
        .then((d) => {
          collected.push(...d);
        })
        .catch((e) => {
          errors.push(`OpenAlex: ${e?.message || String(e)}`);
        })
    );
    tasks.push(
      fetchCrossref(query)
        .then((d) => {
          collected.push(...d);
        })
        .catch((e) => {
          errors.push(`Crossref: ${e?.message || String(e)}`);
        })
    );
  }

  if (adapters.includes('primary_records')) {
    adaptersRun.push('Federal Register · FEC · Senate LDA · FARA');
    tasks.push(
      fetchPrimaryRecords(query)
        .then((res) => {
          collected.push(...res.docs);
          errors.push(...res.errors);
        })
        .catch((e) => {
          errors.push(`Primary records: ${e?.message || String(e)}`);
        })
    );
  }

  await Promise.all(tasks);

  const seenKeys = new Set<string>(params.existingDocKeys || []);
  const deduped: SourceDoc[] = [];

  for (const doc of collected) {
    const key = doc.pubKey || computePubKey(doc);
    if (seenKeys.has(key) || seenKeys.has(doc.id)) continue;
    seenKeys.add(key);
    seenKeys.add(doc.id);
    deduped.push(doc);
  }

  classifyOriginClusters(deduped);

  return {
    docs: deduped,
    retrievedCount: collected.length,
    dedupedCount: deduped.length,
    adaptersRun,
    errors,
  };
}
