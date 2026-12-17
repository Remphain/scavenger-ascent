import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { InvestigationCase, SourceDoc, TabKey } from '../types/investigation';
import { searchPicturesApi } from '../lib/api';
import { computePubKey, isSafeHttpUrl, uid } from '../lib/scav.ts';
import { emitModuleBusEvent } from '../lib/selfLearningEngine';

interface PictureItem {
  id: string;
  title: string;
  category: 'person' | 'organisation' | 'building' | 'location' | 'event';
  url: string;
  sourceUrl: string;
  provenance: string;
  similarityConfidence: number;
  verifiedIdentity: boolean;
  notes: string;
}

interface PictureFinderTabProps {
  activeCase: InvestigationCase;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onNavigate?: (tab: TabKey) => void;
}

export const PictureFinderTab: React.FC<PictureFinderTabProps> = ({
  activeCase,
  onUpdateCase,
  onNavigate,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('building');
  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [showManualForm, setShowManualForm] = useState(false);

  const [manTitle, setManTitle] = useState('');
  const [manCategory, setManCategory] = useState<PictureItem['category']>('building');
  const [manImageUrl, setManImageUrl] = useState('');
  const [manSourceUrl, setManSourceUrl] = useState('');
  const [manProvenance, setManProvenance] = useState('');

  const [pictures, setPictures] = useState<PictureItem[]>(
    () => (activeCase as any).pictures || []
  );

  useEffect(() => {
    setPictures((activeCase as any).pictures || []);
    setErrorMsg(null);
  }, [activeCase.id, (activeCase as any).pictures]);

  const runSearch = async (queryText: string) => {
    const q = queryText.trim();
    if (!q) return;
    setIsSearching(true);
    setErrorMsg(null);
    try {
      const res = await searchPicturesApi(q, categoryFilter);
      const newItems = (res.pictures || []) as PictureItem[];
      if (newItems.length === 0) {
        setErrorMsg(`No Wikimedia Commons visual records returned for "${q}". Try a shorter entity or place name.`);
      }
      const next = [...newItems, ...pictures];
      setPictures(next);
      onUpdateCase((c) => ({
        ...c,
        pictures: next,
        audit: [
          {
            at: new Date().toISOString(),
            s: `Searched Wikimedia Commons visuals for "${q}" (${newItems.length} result(s))`,
          },
          ...c.audit,
        ],
      }));
      if (newItems.length > 0) {
        void emitModuleBusEvent({
          fromModule: 'picture_finder',
          toModule: 'sources_and_evidence',
          kind: 'picture.indexed',
          caseId: activeCase.id,
          summary: `Indexed ${newItems.length} visual provenance record(s) for "${q}" (identity marked unverified until human review).`,
        });
      }
      setSearchTerm('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Picture search failed.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddPicture = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(searchTerm);
  };

  const handleAddManualPicture = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!manTitle.trim() || !isSafeHttpUrl(manImageUrl.trim())) {
      setErrorMsg('Enter a descriptive title and a valid http(s):// image URL.');
      return;
    }
    const item: PictureItem = {
      id: 'pic_' + uid(),
      title: manTitle.trim(),
      category: manCategory,
      url: manImageUrl.trim(),
      sourceUrl: isSafeHttpUrl(manSourceUrl.trim()) ? manSourceUrl.trim() : manImageUrl.trim(),
      provenance: manProvenance.trim() || 'User-supplied visual record (requires verification)',
      similarityConfidence: 1.0,
      verifiedIdentity: false,
      notes: 'Manually indexed in case gallery; visual identity unverified until corroborated.',
    };
    const next = [item, ...pictures];
    setPictures(next);
    onUpdateCase((c) => ({
      ...c,
      pictures: next,
      audit: [
        { at: new Date().toISOString(), s: `Manually indexed visual record "${item.title}"` },
        ...c.audit,
      ],
    }));
    setManTitle('');
    setManImageUrl('');
    setManSourceUrl('');
    setManProvenance('');
    setShowManualForm(false);
  };

  const handleToggleVerified = (id: string) => {
    const next = pictures.map((p) =>
      p.id === id ? { ...p, verifiedIdentity: !p.verifiedIdentity } : p
    );
    setPictures(next);
    onUpdateCase((c) => ({ ...c, pictures: next }));
  };

  const handleRemove = (id: string) => {
    const next = pictures.filter((p) => p.id !== id);
    setPictures(next);
    onUpdateCase((c) => ({ ...c, pictures: next }));
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">
                Picture Finder &amp; Visual Provenance
              </h1>
              <p className="text-xs text-stone-500 dark:text-zinc-400 mt-0.5">
                Query Wikimedia Commons archival imagery or index primary source visuals while strictly separating visual similarity from verified identity.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {showManualForm ? 'Close Manual Form' : 'Add Photo URL & Source'}
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-md text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleAddPicture} className="space-y-3 pt-2 border-t border-stone-200 dark:border-zinc-800">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search subject image (e.g. Parliament building, organisation headquarters, named figure)..."
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-900 dark:text-zinc-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="person">Person</option>
                <option value="organisation">Organisation</option>
                <option value="building">Building</option>
                <option value="location">Location</option>
                <option value="event">Event</option>
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(activeCase.entities || []).slice(0, 4).map((ent) => (
                <button
                  key={ent.id}
                  type="button"
                  onClick={() => {
                    setSearchTerm(ent.name);
                    void runSearch(ent.name);
                  }}
                  className="px-2.5 py-1 border border-stone-200 dark:border-zinc-700 rounded hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-300"
                >
                  Search "{ent.name}"
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={isSearching || !searchTerm.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              {isSearching ? 'Searching Wikimedia...' : 'Search Wikimedia Commons'}
            </button>
          </div>
        </form>

        {showManualForm && (
          <form
            onSubmit={handleAddManualPicture}
            className="p-4 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md space-y-3 text-xs"
          >
            <div className="font-semibold text-stone-800 dark:text-zinc-200">
              Index Direct Primary Image URL
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={manTitle}
                onChange={(e) => setManTitle(e.target.value)}
                placeholder="Caption / Title *"
                className="px-3 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <select
                value={manCategory}
                onChange={(e) => setManCategory(e.target.value as any)}
                className="px-3 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                <option value="building">Building</option>
                <option value="location">Location</option>
                <option value="organisation">Organisation</option>
                <option value="person">Person</option>
                <option value="event">Event</option>
              </select>
              <input
                type="url"
                value={manImageUrl}
                onChange={(e) => setManImageUrl(e.target.value)}
                placeholder="Direct Image URL (https://...) *"
                className="px-3 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <input
                type="url"
                value={manSourceUrl}
                onChange={(e) => setManSourceUrl(e.target.value)}
                placeholder="Provenance Page URL (https://...)"
                className="px-3 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
            </div>
            <input
              type="text"
              value={manProvenance}
              onChange={(e) => setManProvenance(e.target.value)}
              placeholder="Archival source, credit, license, and capture date..."
              className="w-full px-3 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-1.5 bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold rounded-md"
              >
                Add Visual Record
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Gallery */}
      {pictures.length === 0 ? (
        <div className="p-8 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg text-center space-y-2.5">
          <ImageIcon className="w-7 h-7 text-stone-400 mx-auto" />
          <div className="text-sm font-semibold text-stone-800 dark:text-zinc-200">
            No visual assets indexed in "{activeCase.title}" yet
          </div>
          <p className="text-xs text-stone-500 dark:text-zinc-400 max-w-md mx-auto">
            Search Wikimedia Commons above or index a verified primary photograph URL. Visual similarity alone is never treated as confirmed identity without archival provenance.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {pictures.map((pic) => {
            const isBroken = brokenImages[pic.id] || !isSafeHttpUrl(pic.url);
            return (
              <div
                key={pic.id}
                className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg overflow-hidden flex flex-col"
              >
                <div className="h-48 bg-stone-100 dark:bg-zinc-800 relative overflow-hidden">
                  {!isBroken ? (
                    <img
                      src={pic.url}
                      alt={pic.title}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImages((b) => ({ ...b, [pic.id]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-zinc-800 dark:to-zinc-900">
                      <ImageIcon className="w-7 h-7 text-stone-400 mb-1.5" />
                      <span className="text-xs font-medium text-stone-600 dark:text-zinc-300 line-clamp-2">
                        {pic.title}
                      </span>
                      <span className="text-[11px] text-stone-400 mt-0.5">
                        Preview unavailable — verify via source link below
                      </span>
                    </div>
                  )}
                  <div className="absolute top-3 left-3 px-2 py-1 bg-black/70 text-white text-[10px] font-mono uppercase rounded">
                    {pic.category}
                  </div>
                  <div
                    className={`absolute top-3 right-3 px-2 py-1 text-[10px] font-medium rounded ${
                      pic.verifiedIdentity ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                    }`}
                  >
                    {pic.verifiedIdentity ? 'Verified Identity' : 'Visual Similarity Only'}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                      {pic.title}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-zinc-400">{pic.provenance}</p>
                    <p className="text-xs text-stone-600 dark:text-zinc-300 pt-1">{pic.notes}</p>
                  </div>

                  <div className="pt-3 border-t border-stone-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-stone-400">
                        Match: {(pic.similarityConfidence * 100).toFixed(0)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleVerified(pic.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 border border-stone-200 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800 text-[11px] font-medium"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {pic.verifiedIdentity ? 'Mark Unverified' : 'Verify Identity'}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            sessionStorage.setItem(
                              'scavenger_studio_handoff',
                              JSON.stringify({
                                id: pic.id,
                                title: pic.title,
                                url: pic.url,
                                sourceUrl: pic.sourceUrl,
                                provenance: pic.provenance,
                                category: pic.category,
                              })
                            );
                          } catch {
                            // Ignore quota errors
                          }
                          onNavigate?.('photo_studio');
                        }}
                        className="px-2 py-1 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 rounded hover:bg-blue-50 dark:hover:bg-blue-950/30 text-[11px] font-medium whitespace-nowrap"
                      >
                        Open in Studio →
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetUrl = isSafeHttpUrl(pic.sourceUrl) ? pic.sourceUrl : pic.url;
                          const doc: SourceDoc = {
                            id: 'vis_' + uid(),
                            title: `Visual Record: ${pic.title}`,
                            url: targetUrl,
                            date: new Date().toISOString().slice(0, 10),
                            text: `${pic.title}. Category: ${pic.category}. Provenance: ${pic.provenance}. Status: ${
                              pic.verifiedIdentity ? 'Verified identity' : 'Visual similarity only — requires verification'
                            }. ${pic.notes}`,
                            ret: 'snippet',
                            root: 'Visual Provenance',
                            provider: 'Picture Finder',
                            category: 'institutional',
                            pubKey: computePubKey({ url: targetUrl, title: pic.title }),
                            ingestedAt: new Date().toISOString(),
                            extracted: false,
                          };
                          onUpdateCase((c) => ({
                            ...c,
                            docs: c.docs.some((d) => d.pubKey === doc.pubKey) ? c.docs : [doc, ...c.docs],
                            audit: [
                              {
                                at: new Date().toISOString(),
                                s: `[Picture Finder -> Sources] Attached visual record "${pic.title}" to Sources Ledger.`,
                              },
                              ...c.audit,
                            ],
                          }));
                          void emitModuleBusEvent({
                            fromModule: 'picture_finder',
                            toModule: 'sources_ledger',
                            kind: 'document.added',
                            caseId: activeCase.id,
                            summary: `Visual record "${pic.title}" attached to Sources Ledger (${pic.verifiedIdentity ? 'verified' : 'provisional'}).`,
                          });
                          onNavigate?.('sources');
                        }}
                        className="px-2 py-1 border border-stone-200 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800 text-[11px] font-medium whitespace-nowrap"
                      >
                        Add to Sources →
                      </button>
                      {isSafeHttpUrl(pic.sourceUrl) && (
                        <a
                          href={pic.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                        >
                          Source <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemove(pic.id)}
                        className="p-1 text-stone-400 hover:text-red-600 rounded"
                        aria-label="Remove picture"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
