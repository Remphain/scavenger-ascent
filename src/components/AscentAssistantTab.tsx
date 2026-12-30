import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  CornerDownLeft,
  Image as ImageIcon,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react';
import type {
  AscentAssistantMessage,
  AscentCommandExecutionStatus,
  AscentDataFreshness,
  AscentEcosystemState,
} from '../types/ascent.ts';
import type { InvestigationCase } from '../types/investigation.ts';
import type { ChatImageAttachment, ImageServiceSnapshot, MediaAsset } from '../types/media.ts';
import {
  clearAscentAssistantHistoryApi,
  fetchImageServiceStatusApi,
  fetchMediaAssetsApi,
  sendAscentAssistantMessageApi,
  uploadMediaReferenceApi,
} from '../lib/api.ts';
import {
  ChatImageAttachmentCard,
  type StudioHandoffPayload,
} from './ChatImageAttachmentCard.tsx';

interface Props {
  state: AscentEcosystemState;
  activeCase: InvestigationCase | null;
  onStateUpdate: (state: AscentEcosystemState) => void;
  onNavigateSection?: (sectionKey: any) => void;
  onUpdateCase?: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onOpenInPhotoStudio?: (handoff: StudioHandoffPayload) => void;
}

const QUICK_COMMANDS = [
  { label: '🌅 Morning Briefing', text: 'Give me my morning intelligence briefing' },
  { label: '📊 Market Overview', text: 'Analyse current market conditions' },
  { label: '🌦️ Global Weather', text: 'Monitor significant weather developments worldwide' },
  { label: '💼 Trading Performance', text: 'Review my simulated trading performance' },
  { label: '🌐 Global Developments', text: "Summarise today's important global developments" },
  { label: '📈 Weekly Dossier', text: 'Prepare my weekly intelligence report' },
  { label: '⚖️ Compare Weeks', text: "Compare this week's developments with last week's" },
  { label: '🔔 Configure Alert', text: 'Alert me when significant weather or market shifts occur' },
];

export const AscentAssistantTab: React.FC<Props> = ({
  state,
  activeCase,
  onStateUpdate,
  onNavigateSection,
  onUpdateCase,
  onOpenInPhotoStudio,
}) => {
  const [messages, setMessages] = useState<AscentAssistantMessage[]>(state.assistantMessages || []);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageStatus, setImageStatus] = useState<ImageServiceSnapshot | null>(null);
  const [libraryAssets, setLibraryAssets] = useState<MediaAsset[]>([]);
  const [selectedRefAssetId, setSelectedRefAssetId] = useState('');
  const [referenceAuthorized, setReferenceAuthorized] = useState(false);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const refUploadInputRef = useRef<HTMLInputElement | null>(null);

  const refreshMediaContext = async () => {
    try {
      const [statusRes, assetsRes] = await Promise.all([
        fetchImageServiceStatusApi(),
        fetchMediaAssetsApi(activeCase?.id),
      ]);
      setImageStatus(statusRes);
      setLibraryAssets(assetsRes.assets || []);
    } catch {
      // Keep chat responsive even if media status endpoint fails
    }
  };

  useEffect(() => {
    setMessages(state.assistantMessages || []);
  }, [state.assistantMessages]);

  useEffect(() => {
    void refreshMediaContext();
    const onUpdated = () => {
      void refreshMediaContext();
    };
    window.addEventListener('scavenger-media-updated', onUpdated);
    return () => window.removeEventListener('scavenger-media-updated', onUpdated);
  }, [activeCase?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleUploadReference = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please upload a PNG, JPEG, or WebP image file as reference.');
      return;
    }
    setUploadingRef(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await uploadMediaReferenceApi({
        name: file.name,
        dataUrl,
        caseId: activeCase?.id,
        caseTitle: activeCase?.title,
        sourceContext: 'scavenger_chat',
        authorized: referenceAuthorized,
      });
      setSelectedRefAssetId(res.asset.id);
      await refreshMediaContext();
      window.dispatchEvent(new CustomEvent('scavenger-media-updated'));
    } catch (err: any) {
      setError(err?.message || 'Could not upload reference image.');
    } finally {
      setUploadingRef(false);
    }
  };

  const handleRefineImage = (att: ChatImageAttachment) => {
    setSelectedRefAssetId(att.assetId);
    setReferenceAuthorized(true);
    setInput((prev) => (prev.trim().toLowerCase().startsWith('refine') ? prev : 'Refine this image: '));
    inputRef.current?.focus();
  };

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || input).trim();
    if (!text || sending) return;

    setInput('');
    setSending(true);
    setError(null);

    // Optimistic user message
    const tempUserMsg: AscentAssistantMessage = {
      id: `temp_${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toISOString(),
      content: text,
      referenceAssetId: selectedRefAssetId || undefined,
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const res = await sendAscentAssistantMessageApi(text, activeCase, {
        referenceAssetId: selectedRefAssetId || undefined,
        referenceAuthorized,
      });
      onStateUpdate(res.state);
      setMessages(res.state.assistantMessages);
      if (res.message?.imageAttachment) {
        setSelectedRefAssetId('');
        await refreshMediaContext();
        window.dispatchEvent(new CustomEvent('scavenger-media-updated'));
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to execute assistant command.');
    } finally {
      setSending(false);
    }
  };

  const handleClearHistory = async () => {
    try {
      const res = await clearAscentAssistantHistoryApi();
      setConfirmClear(false);
      onStateUpdate(res.state);
      setMessages([]);
    } catch (err: any) {
      setError(err?.message || 'Failed to clear history.');
    }
  };

  const getStatusBadge = (status?: AscentCommandExecutionStatus) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-800/60">
            <CheckCircle2 className="h-3 w-3" /> Completed
          </span>
        );
      case 'scheduled':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-blue-950/60 px-2 py-0.5 text-[10px] font-semibold text-blue-400 border border-blue-800/60">
            <Clock className="h-3 w-3" /> Scheduled in Tasks
          </span>
        );
      case 'running':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-amber-950/60 px-2 py-0.5 text-[10px] font-semibold text-amber-400 border border-amber-800/60">
            <Loader2 className="h-3 w-3 animate-spin" /> Running
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-rose-950/60 px-2 py-0.5 text-[10px] font-semibold text-rose-400 border border-rose-800/60">
            <AlertCircle className="h-3 w-3" /> Failed
          </span>
        );
      default:
        return null;
    }
  };

  const getFreshnessBadge = (freshness?: AscentDataFreshness) => {
    switch (freshness) {
      case 'live':
        return (
          <span className="rounded bg-emerald-900/40 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300 border border-emerald-800/40">
            ● Live Data
          </span>
        );
      case 'cached':
        return (
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-medium text-slate-300 border border-slate-700">
            ○ Cached
          </span>
        );
      case 'historical':
        return (
          <span className="rounded bg-amber-950/50 px-1.5 py-0.5 text-[9px] font-medium text-amber-300 border border-amber-800/40">
            ◷ Historical
          </span>
        );
      case 'unavailable':
        return (
          <span className="rounded bg-rose-950/50 px-1.5 py-0.5 text-[9px] font-medium text-rose-400 border border-rose-800/40">
            ✕ Unavailable
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex h-full flex-col space-y-4">
      {/* Top Assistant Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-500 shadow-md">
            <Bot className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-100">ASCENT Interactive Assistant</h2>
              <span className="rounded-full bg-cyan-950 px-2 py-0.5 text-[10px] font-semibold text-cyan-300 border border-cyan-800/60">
                Natural-Language Intelligence Engine
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Conversational control across routines, market structures, global weather, and SCAVENGER dossiers.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onNavigateSection && (
            <button
              onClick={() => onNavigateSection('task_manager')}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-750"
            >
              <Calendar className="h-3.5 w-3.5 text-cyan-400" />
              Task Manager
            </button>
          )}
          {confirmClear ? (
            <span className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleClearHistory()}
                className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={messages.length === 0}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 disabled:opacity-40"
            >
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {/* Quick Action Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Sparkles className="h-3 w-3 text-cyan-400" /> Routines:
        </span>
        {QUICK_COMMANDS.map((chip, idx) => (
          <button
            key={idx}
            disabled={sending}
            onClick={() => handleSend(chip.text)}
            className="whitespace-nowrap rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-1 text-xs text-slate-300 transition-colors hover:border-cyan-600/60 hover:bg-slate-850 hover:text-cyan-200 disabled:opacity-50"
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Error banner */}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-800/80 bg-rose-950/60 p-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-rose-400 hover:text-rose-100">
            ✕
          </button>
        </div>
      )}

      {/* Messages Scroll View */}
      <div className="flex-1 space-y-4 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60 p-4 min-h-[440px]">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center space-y-3 text-center text-slate-400 py-16">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-cyan-400 border border-slate-800 shadow-inner">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-200">How can ASCENT assist your intelligence workflow today?</p>
              <p className="max-w-md text-xs text-slate-400 mt-1">
                Request your morning briefing, examine market structure for XAUUSD, monitor severe weather in any city worldwide, or review simulated trading risk.
              </p>
            </div>
            <div className="grid max-w-lg grid-cols-2 gap-2 text-left pt-2">
              <button
                onClick={() => handleSend('Give me my morning intelligence briefing')}
                className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs text-slate-300 hover:border-cyan-500 hover:bg-slate-850 transition"
              >
                <div className="font-semibold text-cyan-300">🌅 Morning Briefing</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Global weather, market open & alerts</div>
              </button>
              <button
                onClick={() => handleSend('Analyse current market conditions')}
                className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs text-slate-300 hover:border-cyan-500 hover:bg-slate-850 transition"
              >
                <div className="font-semibold text-cyan-300">📊 Market Conditions</div>
                <div className="text-[11px] text-slate-400 mt-0.5">XAUUSD / NAS100 ICT structural review</div>
              </button>
              <button
                onClick={() => handleSend('Monitor significant weather developments worldwide')}
                className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs text-slate-300 hover:border-cyan-500 hover:bg-slate-850 transition"
              >
                <div className="font-semibold text-cyan-300">🌦️ Global Weather</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Worldwide severe hazard alerts & any city lookup</div>
              </button>
              <button
                onClick={() => handleSend('Prepare my weekly intelligence report')}
                className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 text-xs text-slate-300 hover:border-cyan-500 hover:bg-slate-850 transition"
              >
                <div className="font-semibold text-cyan-300">📈 Weekly Intelligence Report</div>
                <div className="text-[11px] text-slate-400 mt-0.5">6-sector macro synthesis & preserved dissent</div>
              </button>
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.sender === 'user';
            return (
              <div
                key={m.id}
                className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-cyan-600 to-blue-600 shadow">
                    <Bot className="h-4 w-4 text-white" />
                  </div>
                )}

                <div
                  className={`max-w-3xl space-y-2 rounded-xl p-4 text-xs leading-relaxed shadow-sm ${
                    isUser
                      ? 'border border-cyan-800/70 bg-cyan-950/70 text-cyan-50'
                      : 'border border-slate-800 bg-slate-900/90 text-slate-200'
                  }`}
                >
                  {/* Assistant Message Metadata Header */}
                  {!isUser && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2 text-[10px]">
                      <div className="flex items-center gap-1.5">
                        {getStatusBadge(m.executionStatus)}
                        {getFreshnessBadge(m.dataFreshness)}
                        {m.commandParsed?.targetModule && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-400 uppercase font-mono">
                            {m.commandParsed.targetModule}
                          </span>
                        )}
                      </div>
                      <span className="text-slate-400 font-mono">
                        {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )}

                  {/* Primary text content */}
                  <div className="whitespace-pre-wrap font-sans text-xs">{m.content}</div>

                  {m.imageUnavailableReason && !m.imageAttachment && (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-700/60 bg-amber-950/40 p-2.5 text-[11px] text-amber-200">
                      <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                      <div>
                        <div className="font-semibold">Image generation unavailable / blocked</div>
                        <div className="text-amber-200/90 mt-0.5">{m.imageUnavailableReason}</div>
                      </div>
                    </div>
                  )}

                  {m.imageAttachment && (
                    <ChatImageAttachmentCard
                      attachment={m.imageAttachment}
                      sourceContext="scavenger_chat"
                      activeCase={activeCase}
                      onUpdateCase={onUpdateCase}
                      onRefine={handleRefineImage}
                      onOpenInPhotoStudio={onOpenInPhotoStudio}
                      variant="dark"
                    />
                  )}

                  {/* Structured Payload Rendering (Cards, Metrics, Sources, Actions) */}
                  {m.structuredPayload && (
                    <div className="mt-3 space-y-3 pt-2">
                      {/* Metric summary bar */}
                      {m.structuredPayload.metrics && m.structuredPayload.metrics.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {m.structuredPayload.metrics.map((met, i) => (
                            <div key={i} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-center">
                              <div className="text-[10px] text-slate-400 uppercase tracking-wider">{met.label}</div>
                              <div className="text-sm font-bold text-cyan-300 mt-0.5">{String(met.value)}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Sections breakdown */}
                      {m.structuredPayload.sections && (
                        <div className="space-y-2">
                          {m.structuredPayload.sections.map((sec, i) => (
                            <div key={i} className="rounded-lg border border-slate-800/80 bg-slate-950/50 p-2.5">
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="font-semibold text-slate-200 text-xs">{sec.heading}</span>
                                {sec.badge && (
                                  <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-400">
                                    {sec.badge}
                                  </span>
                                )}
                              </div>
                              <ul className="space-y-1 text-[11px] text-slate-300">
                                {sec.items.map((item, j) => (
                                  <li key={j} className="flex items-start gap-1.5">
                                    <span className="text-cyan-400 mt-0.5">•</span>
                                    <span>{item}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Sources provenance */}
                      {m.structuredPayload.sources && m.structuredPayload.sources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 pt-1">
                          <span className="font-semibold text-slate-400">Provable Sources:</span>
                          {m.structuredPayload.sources.map((src, idx) => (
                            <span key={idx} className="rounded bg-slate-800/60 px-1.5 py-0.5 border border-slate-700/50 text-slate-300">
                              {src.name} ({src.freshness})
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Suggested Action Chips */}
                      {m.structuredPayload.suggestedActions && m.structuredPayload.suggestedActions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
                          <span className="text-[10px] font-semibold text-cyan-400 flex items-center gap-1">
                            <Zap className="h-3 w-3" /> Next Actions:
                          </span>
                          {m.structuredPayload.suggestedActions.map((act, idx) => (
                            <button
                              key={idx}
                              onClick={() => handleSend(act.command)}
                              className="rounded border border-cyan-800/70 bg-cyan-950/60 px-2 py-0.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-900 transition"
                            >
                              {act.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-800 shadow">
                    <User className="h-4 w-4 text-cyan-100" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex gap-3 justify-start">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-cyan-600 to-blue-600 shadow">
              <Bot className="h-4 w-4 text-white" />
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3 text-xs text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              <span>ASCENT is querying ecosystem modules and synthesizing structured intelligence...</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Shared Image & Reference Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-300">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium border ${
              imageStatus && imageStatus.readyAdapterCount > 0
                ? 'border-emerald-700/60 bg-emerald-950/50 text-emerald-300'
                : 'border-amber-700/60 bg-amber-950/50 text-amber-300'
            }`}
          >
            <ImageIcon className="h-3 w-3" />
            {imageStatus && imageStatus.readyAdapterCount > 0
              ? `Image Engine Ready (${imageStatus.readyAdapterCount} active)`
              : 'Image Adapters Unconfigured'}
          </span>

          <input
            ref={refUploadInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadReference(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={uploadingRef}
            onClick={() => refUploadInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            <Upload className="h-3 w-3" />
            {uploadingRef ? 'Uploading...' : 'Attach Reference'}
          </button>

          <select
            value={selectedRefAssetId}
            onChange={(e) => setSelectedRefAssetId(e.target.value)}
            className="max-w-[200px] rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200"
            title="Select image from Shared Studio & Chat Library"
          >
            <option value="">No reference ({libraryAssets.length} in library)</option>
            {libraryAssets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title.slice(0, 32)} ({a.origin === 'uploaded_reference' ? 'Ref' : 'Gen'})
              </option>
            ))}
          </select>

          {selectedRefAssetId && (
            <button
              type="button"
              onClick={() => setSelectedRefAssetId('')}
              className="inline-flex items-center gap-0.5 rounded border border-slate-700 px-1.5 py-0.5 text-slate-400 hover:text-slate-100"
              title="Clear selected reference"
            >
              <X className="h-3 w-3" /> Clear
            </button>
          )}
        </div>

        <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-300">
          <input
            type="checkbox"
            checked={referenceAuthorized}
            onChange={(e) => setReferenceAuthorized(e.target.checked)}
          />
          <span>Authorise reference image for AI transformation</span>
        </label>
      </div>

      {/* Input Form Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-2 shadow-sm"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          disabled={sending}
          onChange={(e) => setInput(e.target.value)}
          placeholder='Ask ASCENT anything or request an image (e.g. "Create a diagram of shipping corridors", "Refine this image...")'
          className="flex-1 bg-transparent px-3 py-2 text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="flex h-8 items-center gap-1 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow transition-colors hover:bg-cyan-500 disabled:opacity-40"
        >
          <span>Send</span>
          <CornerDownLeft className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
};
