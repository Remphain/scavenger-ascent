import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  GraduationCap,
  History,
  Image as ImageIcon,
  Languages,
  Layers,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { InvestigationCase, SourceDoc } from '../types/investigation.ts';
import type {
  AdreCrossSourceProfile,
  AdreLearningHistoryEntry,
  AdreNarrativeProfile,
  AdreStudioDocument,
  AdreStudioMode,
} from '../types/adre.ts';
import type { ChatImageAttachment, ImageServiceSnapshot, MediaAsset } from '../types/media.ts';
import {
  adreConvoActionApi,
  adreGlossaryActionApi,
  adreLearnedExpressionApi,
  analyzeAdreScriptLanguageApi,
  clearAdreAlertsApi,
  fetchAdreStateApi,
  fetchImageServiceStatusApi,
  fetchMediaAssetsApi,
  forageAdreSourcesApi,
  runAdreChatApi,
  runAdreTutorApi,
  updateAdrePrefsApi,
  uploadMediaReferenceApi,
  type AdreWorkspaceClientState,
} from '../lib/api.ts';
import {
  ChatImageAttachmentCard,
  type StudioHandoffPayload,
} from './ChatImageAttachmentCard.tsx';
import { AcademyCloneWorkbench } from './AcademyCloneWorkbench.tsx';
import { mapAdreLevelToStudyLevel } from '../data/educationAcademy.ts';
import { runAutonomousCurriculumSync } from '../lib/autonomousCurriculumEngine.ts';
import {
  clearAdreStudioDb,
  createEmptyStudioSnapshot,
  loadAdreStudioSnapshot,
  saveAdreStudioSnapshot,
  type AdreStudioSnapshot,
} from '../lib/adreDb.ts';
import { ADRE_SAFETY_GATE_NOTICE, evaluateAdreSafetyGate } from '../lib/adreRules.ts';
import {
  buildCrossReferencedChatContext,
  buildCrossSourceProfile,
  buildNarrativeProfile,
  detectFileFormat,
  isCorruptBinaryGarbage,
  runDocumentPipeline,
} from '../lib/adreStudioEngine.ts';
import { computePubKey, uid } from '../lib/scav.ts';

import type { AdreSubTabKey } from '../lib/navigation.ts';

interface AdreWorkspaceTabProps {
  activeCase: InvestigationCase;
  initialSubTab?: AdreSubTabKey;
  onSubTabChange?: (subTab: AdreSubTabKey) => void;
  onUpdateCase: (updater: (c: InvestigationCase) => InvestigationCase) => void;
  onOpenInPhotoStudio?: (handoff: StudioHandoffPayload) => void;
}

const ADAPTER_OPTIONS = [
  { id: 'openalex', label: 'OpenAlex (Scholarly Works)' },
  { id: 'crossref', label: 'Crossref (DOI Registry)' },
  { id: 'gutendex', label: 'Project Gutenberg (Gutendex PD)' },
  { id: 'ia', label: 'Internet Archive (Catalog)' },
];

const ADRE_LANGUAGES = [
  'English',
  'isiXhosa',
  'isiZulu',
  'isiNdebele',
  'Sesotho',
  'Setswana',
  'Sepedi',
  'Tshivenda',
  'Xitsonga',
  'siSwati',
  'Other',
];

const ADRE_DISCIPLINES = [
  'Mathematics',
  'English',
  'Science',
  'Social Sciences',
  'History',
  'Geography',
  'Languages',
  'Business & Finance',
  'Law (general concepts)',
  'Engineering (concepts)',
  'Health (general concepts)',
  'Arts',
  'Computer Science',
];

const ADRE_STUDY_LEVELS = [
  'Grade 1-3',
  'Grade 4-6',
  'Grade 7-9',
  'Grade 10-12',
  'University / College',
  'Continuing learning',
];

const STUDIO_MODES: Array<{ value: AdreStudioMode; label: string }> = [
  { value: 'auto', label: 'Auto (picks up style automatically)' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'direct', label: 'Direct & Simple' },
  { value: 'curious', label: 'Curious & Socratic' },
  { value: 'reflective', label: 'Reflective' },
  { value: 'witty', label: 'Light & Witty' },
  { value: 'screenplay-aware', label: 'Script & Dialogue Analysis (natural prose replies)' },
];

const REGISTER_TAGS = [
  'Standard',
  'Informal',
  'Slang or local',
  'New or changing',
  'Not sure',
] as const;

const CAPABILITY_MATRIX: Array<[string, string]> = [
  [
    'Layer 1: Harm & Safety Gate (v1)',
    'Operational (pattern-v1) — blocks weapon, bomb, poison, malware & self-harm how-to; allows history, victims, laws & defense. Semantic AI screening requires a connected AI provider.',
  ],
  [
    'Layer 2b: Narrative Learning Studio & Document Extractor',
    'Operational offline & online — real page-by-page PDF.js extraction plus .xlsx, .docx & .pptx text extraction, IndexedDB persistence, duplicate protection, and cross-source profiles.',
  ],
  [
    'Scanned Image PDFs (OCR)',
    'Honest limit — OCR is not built into the app yet. Scanned PDFs (<20 characters) go to OCR Needed without faking text.',
  ],
  [
    'Layer 2: Andre Tutor + Reply Rule v1 & Studio Modes',
    'Operational — gentle question restatement, adaptation intensity (0–100), Web Speech Read Aloud & Mic input where supported. Live AI answers require a configured AI provider.',
  ],
  [
    'ADRE Forage & Copyright Zone Triage',
    'Operational — harvests OpenAlex, Crossref, Gutendex & Internet Archive metadata leads with strict Zone 1 / Zone 2 quarantine.',
  ],
  [
    'Bilingual Glossary & Ask-a-Speaker Cards',
    'Operational — preserves original phrasing immutably, tracks register/tone tags, and exports/imports 3-sentence review cards for native speakers.',
  ],
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function summarizeProfileForChat(
  single: AdreNarrativeProfile | null,
  cross: AdreCrossSourceProfile | null
): string | undefined {
  if (cross) {
    return `Cross-source narrative summary (${cross.sourceCount} files: ${cross.sourceNames.join(', ')}): Top shared themes=${cross.sharedThemes
      .slice(0, 6)
      .map((t) => `${t.theme}(${t.docCount})`)
      .join(', ')}; Tone signals=${cross.sharedToneSignals
      .slice(0, 4)
      .map((s) => s.signal)
      .join(', ')}; Speakers=${cross.sharedSpeakers
      .slice(0, 5)
      .map((s) => s.speaker)
      .join(', ')}.`;
  }
  if (single) {
    return `Source "${single.sourceName}" (${single.sourceFormat}, ${single.pageCount} pages): Register=${single.registerClassification}; Tone signals=${single.toneSignals.join(', ')}; Top themes=${single.topThemes
      .slice(0, 6)
      .join(', ')}; Scenes=${single.sceneHeadings.length}; Speakers=${single.speakers
      .slice(0, 5)
      .map((s) => `${s.name}(${s.turns})`)
      .join(', ')}.`;
  }
  return undefined;
}

export const AdreWorkspaceTab: React.FC<AdreWorkspaceTabProps> = ({
  activeCase,
  initialSubTab,
  onSubTabChange,
  onUpdateCase,
  onOpenInPhotoStudio,
}) => {
  const [subTab, setSubTab] = useState<AdreSubTabKey>(initialSubTab || 'studio');
  const [state, setState] = useState<AdreWorkspaceClientState | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const changeSubTab = (next: AdreSubTabKey) => {
    setSubTab(next);
    onSubTabChange?.(next);
  };
  const [infoBanner, setInfoBanner] = useState<string | null>(null);

  // Studio IndexedDB State
  const [studio, setStudio] = useState<AdreStudioSnapshot>(() => createEmptyStudioSnapshot());
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'localstorage'>('indexeddb');
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [viewTextDocId, setViewTextDocId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const fileMapRef = useRef<Map<string, File>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const speakerCardInputRef = useRef<HTMLInputElement | null>(null);

  // Forage form
  const [forageTopic, setForageTopic] = useState('');
  const [selectedAdapters, setSelectedAdapters] = useState<string[]>(['openalex', 'crossref']);
  const [isForaging, setIsForaging] = useState(false);
  const [zoneFilter, setZoneFilter] = useState<'all' | 'zone1' | 'zone2'>('all');

  // Chat state
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [imageStatus, setImageStatus] = useState<ImageServiceSnapshot | null>(null);
  const [libraryAssets, setLibraryAssets] = useState<MediaAsset[]>([]);
  const [selectedRefAssetId, setSelectedRefAssetId] = useState('');
  const [referenceAuthorized, setReferenceAuthorized] = useState(false);
  const [uploadingRef, setUploadingRef] = useState(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatRefUploadRef = useRef<HTMLInputElement | null>(null);

  const refreshMediaContext = async () => {
    try {
      const [statusRes, assetsRes] = await Promise.all([
        fetchImageServiceStatusApi(),
        fetchMediaAssetsApi(activeCase?.id),
      ]);
      setImageStatus(statusRes);
      setLibraryAssets(assetsRes.assets || []);
    } catch {
      // Non-fatal if image service status is temporarily unreachable
    }
  };

  useEffect(() => {
    if (subTab === 'chat') {
      void refreshMediaContext();
    }
  }, [subTab, activeCase?.id]);

  useEffect(() => {
    const onUpdated = () => {
      void refreshMediaContext();
    };
    window.addEventListener('scavenger-media-updated', onUpdated);
    return () => window.removeEventListener('scavenger-media-updated', onUpdated);
  }, [activeCase?.id]);

  // Autonomously synthesize courses, tests & exams from uploaded PDFs/scripts (handover files excluded)
  useEffect(() => {
    const readyDocs = studio.documents.filter(
      (d) => d.status === 'ready' && d.extractedText && d.extractedText.trim().length > 100
    );
    if (readyDocs.length > 0) {
      runAutonomousCurriculumSync({ adreDocs: readyDocs, includeSentFiles: true });
    }
  }, [studio.documents.length]);

  // Tutor state
  const [tutorInput, setTutorInput] = useState('');
  const [isTutoring, setIsTutoring] = useState(false);

  // Speech I/O state
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [listeningTarget, setListeningTarget] = useState<'tutor' | 'chat' | null>(null);
  const recognitionRef = useRef<any>(null);

  const speechSynthSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const speechRecSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  // Glossary form
  const [glLang, setGlLang] = useState('isiXhosa');
  const [glOrig, setGlOrig] = useState('');
  const [glTr, setGlTr] = useState('');
  const [glConf, setGlConf] = useState<'low' | 'medium' | 'high'>('low');
  const [glRegisterTag, setGlRegisterTag] = useState<(typeof REGISTER_TAGS)[number]>('Not sure');
  const [glToneLabel, setGlToneLabel] = useState('');
  const [glVerified, setGlVerified] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);

  // Language & Reference Learning state
  const [analyzingDocId, setAnalyzingDocId] = useState<string | null>(null);
  const [isAnalyzingAll, setIsAnalyzingAll] = useState(false);
  const [showTeachBar, setShowTeachBar] = useState(false);
  const [showManualStyle, setShowManualStyle] = useState(false);
  const [teachExpr, setTeachExpr] = useState('');
  const [teachNote, setTeachNote] = useState('');
  const [isSavingTeach, setIsSavingTeach] = useState(false);

  // Load workspace + IndexedDB Studio snapshot (and auto-upgrade previously uploaded scripts with phrase/reference data)
  useEffect(() => {
    let active = true;
    Promise.all([fetchAdreStateApi(), loadAdreStudioSnapshot()])
      .then(([wsRes, studioRes]) => {
        if (!active) return;
        setState(wsRes.state);
        if (wsRes.state.prefs.lastTopic) setForageTopic(wsRes.state.prefs.lastTopic);
        if (wsRes.state.prefs.lastAdapters?.length) setSelectedAdapters(wsRes.state.prefs.lastAdapters);

        // Enrich any existing ready scripts loaded from IndexedDB that predate phrase/reference extraction
        let enriched = false;
        const upgradedProfiles = { ...studioRes.snapshot.profilesByDocId };
        for (const doc of studioRes.snapshot.documents) {
          if (doc.status === 'ready' && doc.extractedText.trim().length > 0) {
            const existing = upgradedProfiles[doc.id];
            const hasNoisyHeaders = Boolean(
              existing?.namedReferences?.some((r) =>
                /\b(YELLOW|BLUE|PINK|Revision|CONTINUED)\b/i.test(r.term)
              ) ||
                existing?.recurringPhrases?.some((p) =>
                  /^(of the|in the|to the|on the|at the|and the|from the)$/i.test(p.phrase)
                ) ||
                existing?.topThemes?.some((t) =>
                  /^(back|down|looks|into|eyes|head|hand)$/i.test(t)
                )
            );
            if (!existing || !Array.isArray(existing.recurringPhrases) || hasNoisyHeaders) {
              const fresh = buildNarrativeProfile(doc);
              if (existing?.aiDeepNotes) fresh.aiDeepNotes = existing.aiDeepNotes;
              upgradedProfiles[doc.id] = fresh;
              enriched = true;
            }
          }
        }
        const readyList = studioRes.snapshot.documents.filter(
          (d) => d.status === 'ready' && upgradedProfiles[d.id]
        );
        const autoActiveId =
          studioRes.snapshot.activeDocId ||
          (readyList.length >= 2 ? 'all_cross_source' : readyList[0]?.id || null);

        const finalSnapshot =
          enriched || autoActiveId !== studioRes.snapshot.activeDocId
            ? {
                ...studioRes.snapshot,
                profilesByDocId: upgradedProfiles,
                activeDocId: autoActiveId,
              }
            : studioRes.snapshot;
        if (enriched) {
          void saveAdreStudioSnapshot(finalSnapshot);
        }

        setStudio(finalSnapshot);
        setStorageBackend(studioRes.storageBackend);
        if (studioRes.migratedLegacy) {
          setInfoBanner('Migrated earlier v0.1.0 ADRE Studio data cleanly into IndexedDB.');
        }

        // Automatically self-train across ALL ready scripts in the inventory not yet deep-learned
        const needsDeepLearn = readyList.filter((d) => !upgradedProfiles[d.id]?.aiDeepNotes);
        if (needsDeepLearn.length > 0) {
          void (async () => {
            for (const d of needsDeepLearn) {
              if (!active) break;
              try {
                await handleAnalyzeScriptLanguage(d, { silent: true });
              } catch {
                // continue self-training remaining scripts in inventory
              }
            }
          })();
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err?.message || 'Failed to load ADRE workspace.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (speechSynthSupported) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [speechSynthSupported]);

  // Helper to commit Studio updates safely and persist to IndexedDB
  const commitStudio = (updater: (prev: AdreStudioSnapshot) => AdreStudioSnapshot) => {
    setStudio((prev) => {
      const next = updater(prev);
      void saveAdreStudioSnapshot(next);
      return next;
    });
  };

  const pushHistory = (
    prev: AdreStudioSnapshot,
    entry: Omit<AdreLearningHistoryEntry, 'id' | 'at'>
  ): AdreLearningHistoryEntry[] => {
    const item: AdreLearningHistoryEntry = {
      id: `hist_${uid()}`,
      at: new Date().toISOString(),
      ...entry,
    };
    return [item, ...prev.history].slice(0, 250);
  };

  const readyDocs = useMemo(
    () => studio.documents.filter((d) => d.status === 'ready' && studio.profilesByDocId[d.id]),
    [studio.documents, studio.profilesByDocId]
  );

  const libraryHealth = useMemo(() => {
    const seen = new Set<string>();
    const dupIds: string[] = [];
    const corruptIds: string[] = [];
    for (const d of studio.documents) {
      const key = `${d.name.trim().toLowerCase()}|${d.sizeBytes || 0}`;
      if (seen.has(key)) dupIds.push(d.id);
      else seen.add(key);

      const ext = (d.name.split('.').pop() || '').toLowerCase();
      if (
        ['mp3', 'wav', 'm4a', 'ogg', 'xls', 'zip', '7z'].includes(ext) ||
        isCorruptBinaryGarbage(d.extractedText)
      ) {
        corruptIds.push(d.id);
      }
    }
    return { dupIds, corruptIds };
  }, [studio.documents]);

  const crossSourceProfile = useMemo(
    () => buildCrossSourceProfile(
      studio.documents.filter((d) => !libraryHealth.corruptIds.includes(d.id)),
      studio.profilesByDocId
    ),
    [studio.documents, studio.profilesByDocId, libraryHealth.corruptIds]
  );

  const activeSingleProfile: AdreNarrativeProfile | null = useMemo(() => {
    if (studio.activeDocId && studio.activeDocId !== 'all_cross_source') {
      return studio.profilesByDocId[studio.activeDocId] || null;
    }
    if (studio.activeDocId !== 'all_cross_source' && readyDocs.length > 0) {
      return studio.profilesByDocId[readyDocs[0].id] || null;
    }
    return null;
  }, [studio.activeDocId, studio.profilesByDocId, readyDocs]);

  const activeProfileSummaryForChat = useMemo(() => {
    if (studio.activeDocId === 'all_cross_source' && crossSourceProfile) {
      return summarizeProfileForChat(null, crossSourceProfile);
    }
    return summarizeProfileForChat(activeSingleProfile, null);
  }, [studio.activeDocId, crossSourceProfile, activeSingleProfile]);

  const handleAnalyzeScriptLanguage = async (
    doc: AdreStudioDocument,
    opts?: { silent?: boolean }
  ) => {
    if (doc.status !== 'ready' || !doc.extractedText.trim()) return;
    setAnalyzingDocId(doc.id);
    if (!opts?.silent) {
      setErrorMsg(null);
      setInfoBanner(null);
    }
    try {
      const res = await analyzeAdreScriptLanguageApi({
        docId: doc.id,
        title: doc.name,
        format: doc.format,
        text: doc.extractedText,
      });
      commitStudio((prev) => {
        const existing = prev.profilesByDocId[doc.id] || buildNarrativeProfile(doc);
        const updatedProfile: AdreNarrativeProfile = {
          ...existing,
          aiDeepNotes: res.notes,
        };
        return {
          ...prev,
          profilesByDocId: { ...prev.profilesByDocId, [doc.id]: updatedProfile },
          history: pushHistory(prev, {
            level: 'info',
            action: 'ai_deep_learn',
            docName: doc.name,
            detail: `AI Deep Learning extracted ${res.notes.references.length} reference(s) and ${res.notes.idiomsAndSlang.length} idiom(s)/slang cues via ${res.notes.providerLabel}.`,
          }),
        };
      });
      if (!opts?.silent) {
        setInfoBanner(
          `AI learned references, idioms & conversational tone from "${doc.name}".`
        );
      }
    } catch (err: any) {
      if (!opts?.silent) {
        setErrorMsg(err?.message || `AI deep learning failed for "${doc.name}".`);
      }
    } finally {
      setAnalyzingDocId(null);
    }
  };

  const handleAnalyzeAllReadyScripts = async () => {
    const targets = readyDocs.filter((d) => !studio.profilesByDocId[d.id]?.aiDeepNotes);
    const list = targets.length > 0 ? targets : readyDocs;
    if (list.length === 0) return;
    setIsAnalyzingAll(true);
    setErrorMsg(null);
    for (const d of list) {
      await handleAnalyzeScriptLanguage(d);
    }
    setIsAnalyzingAll(false);
  };

  const handleSaveLearnedExpression = async (exprVal?: string, noteVal?: string, srcLabel?: string) => {
    const expr = (exprVal ?? teachExpr).trim();
    const note = (noteVal ?? teachNote).trim();
    if (!expr || !note) return;
    setIsSavingTeach(true);
    setErrorMsg(null);
    try {
      const res = await adreLearnedExpressionApi({
        action: 'add',
        expr,
        note,
        source: srcLabel || 'User taught in ADRE',
      });
      setState(res.state);
      if (exprVal === undefined) {
        setTeachExpr('');
        setTeachNote('');
        setShowTeachBar(false);
      }
      setInfoBanner(`Saved "${expr}" so ADRE understands this reference going forward.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save expression.');
    } finally {
      setIsSavingTeach(false);
    }
  };

  const downloadJson = (obj: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(u), 3000);
  };

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setIsProcessingUpload(true);
    setErrorMsg(null);
    setInfoBanner(null);

    const seenUploadKeys = new Set(
      studio.documents.map((d) => `${d.name.trim().toLowerCase()}|${d.sizeBytes || 0}`)
    );
    let skippedDupes = 0;

    for (const file of files) {
      const dedupeKey = `${file.name.trim().toLowerCase()}|${file.size || 0}`;
      if (seenUploadKeys.has(dedupeKey)) {
        skippedDupes++;
        continue;
      }
      seenUploadKeys.add(dedupeKey);

      const docId = `studydoc_${uid()}`;
      fileMapRef.current.set(docId, file);

      const placeholder: AdreStudioDocument = {
        id: docId,
        name: file.name,
        format: detectFileFormat(file.name),
        sizeBytes: file.size,
        ingestedAt: new Date().toISOString(),
        status: 'queued',
        progressLabel: 'Queued for extraction...',
        pageCount: 0,
        charCount: 0,
        extractedText: '',
        safetyStatus: 'unscanned',
        hasInMemorySource: true,
      };

      commitStudio((prev) => ({
        ...prev,
        documents: [placeholder, ...prev.documents],
        history: pushHistory(prev, {
          level: 'info',
          action: 'ingest',
          docName: file.name,
          detail: `Queued "${file.name}" (${formatBytes(file.size)}).`,
        }),
      }));

      try {
        const result = await runDocumentPipeline({
          file,
          existingId: docId,
          onStageUpdate: (partial) => {
            setStudio((prev) => ({
              ...prev,
              documents: prev.documents.map((d) =>
                d.id === docId ? { ...d, ...partial, hasInMemorySource: true } : d
              ),
            }));
          },
        });

        commitStudio((prev) => {
          const docs = prev.documents.map((d) => (d.id === docId ? result.doc : d));
          const profilesByDocId = { ...prev.profilesByDocId };
          let nextActive = prev.activeDocId;
          let level: AdreLearningHistoryEntry['level'] = 'info';
          let action: AdreLearningHistoryEntry['action'] = 'profile_build';
          let detail = result.doc.progressLabel;

          if (result.doc.status === 'ocr_needed') {
            level = 'warning';
            action = 'extract';
            detail = `OCR needed for "${file.name}" — PDF contains fewer than 20 text characters. No text was faked.`;
          } else if (result.doc.status === 'waiting') {
            level = 'warning';
            action = 'safety_block';
            detail = result.safetyReason;
          } else if (result.profile) {
            profilesByDocId[docId] = result.profile;
            const totalReady = Object.keys(profilesByDocId).length;
            nextActive = totalReady >= 2 ? 'all_cross_source' : docId;
            action = 'profile_build';
            detail = `Ready: built profile for "${file.name}" (${result.profile.wordCount} words, ${result.profile.pageCount} page/section(s)).`;
          }

          return {
            ...prev,
            documents: docs,
            profilesByDocId,
            activeDocId: nextActive,
            history: pushHistory(prev, { level, action, docName: file.name, detail }),
          };
        });

        // Automatically run AI Deep Learn for references & idioms right after upload completes
        if (result.doc.status === 'ready') {
          void handleAnalyzeScriptLanguage(result.doc, { silent: true });
        }
      } catch (err: any) {
        const msg = err?.message || 'Document extraction failed.';
        commitStudio((prev) => ({
          ...prev,
          documents: prev.documents.map((d) =>
            d.id === docId
              ? {
                  ...d,
                  status: 'failed',
                  progressLabel: 'Extraction failed',
                  errorMsg: msg,
                }
              : d
          ),
          history: pushHistory(prev, {
            level: 'error',
            action: 'error',
            docName: file.name,
            detail: `Failed to process "${file.name}": ${msg}`,
          }),
        }));
      }
    }

    if (skippedDupes > 0) {
      setInfoBanner(`Skipped ${skippedDupes} duplicate file(s) already in your Document Library.`);
    }
    setIsProcessingUpload(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleReprocessDoc = async (doc: AdreStudioDocument) => {
    setErrorMsg(null);
    setInfoBanner(null);
    const liveFile = fileMapRef.current.get(doc.id);

    if (liveFile) {
      try {
        const result = await runDocumentPipeline({
          file: liveFile,
          existingId: doc.id,
          onStageUpdate: (partial) => {
            setStudio((prev) => ({
              ...prev,
              documents: prev.documents.map((d) => (d.id === doc.id ? { ...d, ...partial } : d)),
            }));
          },
        });
        commitStudio((prev) => {
          const profilesByDocId = { ...prev.profilesByDocId };
          if (result.profile) profilesByDocId[doc.id] = result.profile;
          else delete profilesByDocId[doc.id];
          return {
            ...prev,
            documents: prev.documents.map((d) => (d.id === doc.id ? result.doc : d)),
            profilesByDocId,
            history: pushHistory(prev, {
              level: result.doc.status === 'ready' ? 'info' : 'warning',
              action: 'reprocess',
              docName: doc.name,
              detail: `Reprocessed "${doc.name}" -> ${result.doc.status}.`,
            }),
          };
        });
      } catch (err: any) {
        setErrorMsg(err?.message || `Failed to reprocess ${doc.name}`);
      }
      return;
    }

    // Reloaded from IndexedDB without in-memory File handle
    if (doc.extractedText.trim().length >= 20 && doc.status !== 'ocr_needed') {
      const safety = evaluateAdreSafetyGate(doc.extractedText, 'document');
      if (!safety.allowed) {
        commitStudio((prev) => {
          const profilesByDocId = { ...prev.profilesByDocId };
          delete profilesByDocId[doc.id];
          return {
            ...prev,
            documents: prev.documents.map((d) =>
              d.id === doc.id
                ? {
                    ...d,
                    status: 'waiting',
                    safetyStatus: 'waiting',
                    safetyReason: safety.reason,
                    progressLabel: 'Held in Waiting pile by Safety Gate (v1)',
                  }
                : d
            ),
            profilesByDocId,
            history: pushHistory(prev, {
              level: 'warning',
              action: 'safety_block',
              docName: doc.name,
              detail: `Re-checked stored text for "${doc.name}": ${safety.reason}`,
            }),
          };
        });
        return;
      }

      const rebuilt = buildNarrativeProfile({ ...doc, status: 'ready', safetyStatus: 'safety_ok' });
      commitStudio((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === doc.id
            ? {
                ...d,
                status: 'ready',
                safetyStatus: 'safety_ok',
                safetyReason: safety.reason,
                progressLabel: `Re-analysed from stored text (${rebuilt.wordCount} words)`,
              }
            : d
        ),
        profilesByDocId: { ...prev.profilesByDocId, [doc.id]: rebuilt },
        history: pushHistory(prev, {
          level: 'info',
          action: 'reprocess',
          docName: doc.name,
          detail: `Re-evaluated Safety Gate & Profile from stored text for "${doc.name}" (re-upload original file for fresh PDF byte extraction).`,
        }),
      }));
      setInfoBanner(
        `Re-evaluated Safety Gate & Profile for "${doc.name}" from stored text. To re-read raw PDF bytes, upload the file again.`
      );
      return;
    }

    setErrorMsg(
      `Original file for "${doc.name}" is no longer in browser memory after reload and no usable text is stored. Please upload the file again.`
    );
  };

  const handleRemoveDoc = (doc: AdreStudioDocument) => {
    fileMapRef.current.delete(doc.id);
    commitStudio((prev) => {
      const docs = prev.documents.filter((d) => d.id !== doc.id);
      const profilesByDocId = { ...prev.profilesByDocId };
      delete profilesByDocId[doc.id];
      const nextActive =
        prev.activeDocId === doc.id
          ? docs.find((d) => d.status === 'ready')?.id || null
          : prev.activeDocId;
      return {
        ...prev,
        documents: docs,
        profilesByDocId,
        activeDocId: nextActive,
        history: pushHistory(prev, {
          level: 'info',
          action: 'remove',
          docName: doc.name,
          detail: `Removed "${doc.name}" and its narrative profile.`,
        }),
      };
    });
    setConfirmRemoveId(null);
    if (viewTextDocId === doc.id) setViewTextDocId(null);
  };

  const handleClearAllStudio = async () => {
    fileMapRef.current.clear();
    await clearAdreStudioDb();
    setStudio({
      ...createEmptyStudioSnapshot(),
      history: [
        {
          id: `hist_${uid()}`,
          at: new Date().toISOString(),
          level: 'warning',
          action: 'reset',
          detail: 'Cleared all uploaded documents and profiles from Studio storage.',
        },
      ],
    });
    setConfirmClearAll(false);
    setViewTextDocId(null);
  };

  const handleRemoveDuplicates = () => {
    const dupSet = new Set(libraryHealth.dupIds);
    if (dupSet.size === 0) return;
    for (const id of dupSet) fileMapRef.current.delete(id);
    commitStudio((prev) => {
      const docs = prev.documents.filter((d) => !dupSet.has(d.id));
      const profilesByDocId = { ...prev.profilesByDocId };
      for (const id of dupSet) delete profilesByDocId[id];
      const nextActive =
        prev.activeDocId && dupSet.has(prev.activeDocId)
          ? docs.find((d) => d.status === 'ready')?.id || null
          : prev.activeDocId;
      return {
        ...prev,
        documents: docs,
        profilesByDocId,
        activeDocId: nextActive,
        history: pushHistory(prev, {
          level: 'info',
          action: 'remove',
          detail: `Removed ${dupSet.size} duplicate document(s) from library.`,
        }),
      };
    });
    setInfoBanner(`Removed ${dupSet.size} duplicate document(s).`);
  };

  const handleCleanCorrupted = () => {
    const badSet = new Set(libraryHealth.corruptIds);
    if (badSet.size === 0) return;
    for (const id of badSet) fileMapRef.current.delete(id);
    commitStudio((prev) => {
      const docs = prev.documents.filter((d) => !badSet.has(d.id));
      const profilesByDocId = { ...prev.profilesByDocId };
      for (const id of badSet) delete profilesByDocId[id];
      const nextActive =
        prev.activeDocId && badSet.has(prev.activeDocId)
          ? docs.find((d) => d.status === 'ready')?.id || null
          : prev.activeDocId;
      return {
        ...prev,
        documents: docs,
        profilesByDocId,
        activeDocId: nextActive,
        history: pushHistory(prev, {
          level: 'warning',
          action: 'remove',
          detail: `Removed ${badSet.size} unreadable binary/audio file(s) (.mp3/.xls/corrupt .xlsx). Re-upload .xlsx files to extract cleanly.`,
        }),
      };
    });
    setInfoBanner(`Removed ${badSet.size} unreadable file(s). Re-upload your .xlsx catalogues to extract them cleanly.`);
  };

  const handleReadAloud = (msgId: string, text: string) => {
    if (!speechSynthSupported) {
      setErrorMsg('Read Aloud is not supported in this browser or WebView.');
      return;
    }
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.96;
    utter.onend = () => setSpeakingMsgId(null);
    utter.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utter);
  };

  const handleToggleVoiceInput = (target: 'tutor' | 'chat') => {
    if (!speechRecSupported) {
      setErrorMsg('Voice microphone input (SpeechRecognition) is unavailable in this browser.');
      return;
    }
    if (listeningTarget === target && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListeningTarget(null);
      return;
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev: any) => {
      const transcript = ev?.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        if (target === 'tutor') {
          setTutorInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        } else {
          setChatInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      }
    };
    rec.onerror = () => setListeningTarget(null);
    rec.onend = () => setListeningTarget(null);
    recognitionRef.current = rec;
    setListeningTarget(target);
    rec.start();
  };

  const handleForage = async () => {
    if (!forageTopic.trim() || selectedAdapters.length === 0) return;
    setIsForaging(true);
    setErrorMsg(null);
    try {
      const res = await forageAdreSourcesApi(forageTopic.trim(), selectedAdapters);
      setState(res.state);
    } catch (err: any) {
      setErrorMsg(err?.message || 'ADRE forage failed.');
    } finally {
      setIsForaging(false);
    }
  };

  const promoteLeadToSources = (lead: AdreWorkspaceClientState['sources'][number]) => {
    const doc: SourceDoc = {
      id: 'adre_' + uid(),
      title: lead.title,
      url: lead.url,
      date: lead.date,
      text: `${lead.title}. Origin: ${lead.origin} (${lead.cls}). Access: ${lead.access}. Zoning: ${lead.zone}. Retrieval: metadata only — inspect original source before citing.`,
      ret: 'headline',
      root: lead.origin,
      provider: `ADRE Forage (${lead.origin})`,
      category:
        lead.origin.includes('OpenAlex') || lead.origin.includes('Crossref')
          ? 'academic'
          : 'institutional',
      pubKey: computePubKey({ url: lead.url, title: lead.title, date: lead.date }),
      ingestedAt: new Date().toISOString(),
      extracted: false,
    };
    onUpdateCase((c) => ({
      ...c,
      docs: c.docs.some((d) => d.pubKey === doc.pubKey) ? c.docs : [doc, ...c.docs],
      audit: [
        {
          at: new Date().toISOString(),
          s: `[ADRE Forage -> Sources] Promoted unverified metadata lead "${lead.title}" (${lead.zone}).`,
        },
        ...c.audit,
      ],
    }));
  };

  const handleUploadChatReference = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a PNG, JPEG, or WebP image as a reference.');
      return;
    }
    setUploadingRef(true);
    setErrorMsg(null);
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
        sourceContext: 'adre_chat',
        authorized: referenceAuthorized,
      });
      setSelectedRefAssetId(res.asset.id);
      await refreshMediaContext();
      window.dispatchEvent(new CustomEvent('scavenger-media-updated'));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Reference upload failed.');
    } finally {
      setUploadingRef(false);
    }
  };

  const handleRefineChatImage = (att: ChatImageAttachment) => {
    setSelectedRefAssetId(att.assetId);
    setReferenceAuthorized(true);
    setChatInput((prev) =>
      prev.trim().toLowerCase().startsWith('refine') ? prev : 'Refine this image: '
    );
    chatInputRef.current?.focus();
  };

  const handleSendChat = async () => {
    if (!chatInput.trim() || !state) return;
    setIsChatting(true);
    setErrorMsg(null);
    try {
      const msgText = chatInput.trim();
      const learnEnabled = state.prefs.learnFromScripts !== false;
      const includeDocs = state.prefs.sendDocs !== false;
      const docExcerpts = includeDocs
        ? activeCase.docs.slice(0, 6).map((d) => ({ title: d.title, excerpt: d.text.slice(0, 1000) }))
        : [];
      const currentConvo =
        state.convos.find((c) => c.id === state.activeConvoId) || state.convos[0];
      const recentMsgs = (currentConvo?.msgs || [])
        .filter((m) => m.role === 'user')
        .slice(-4)
        .map((m) => m.text);

      const crossCtx = learnEnabled
        ? buildCrossReferencedChatContext({
            query: msgText,
            recentMessages: recentMsgs,
            docs: studio.documents,
            profilesByDocId: studio.profilesByDocId,
            crossSource: crossSourceProfile,
            extraDocs: includeDocs ? activeCase.docs : [],
            glossary: state.glossary,
            learnedExpressions: state.learnedExpressions,
          })
        : null;

      const res = await runAdreChatApi({
        convoId: state.activeConvoId,
        message: msgText,
        personality: state.prefs.personality,
        studioMode: state.prefs.studioMode || 'auto',
        adaptationIntensity:
          typeof state.prefs.adaptationIntensity === 'number'
            ? state.prefs.adaptationIntensity
            : 65,
        activeProfileSummary: learnEnabled ? activeProfileSummaryForChat : undefined,
        languageContextSummary: crossCtx ? crossCtx.contextText : undefined,
        matchedReferences: crossCtx
          ? crossCtx.matchedReferences.map((m) => ({
              sourceName: m.sourceName,
              snippet: m.snippet,
            }))
          : [],
        selectedScripts: crossCtx
          ? crossCtx.selectedScripts.map((s) =>
              s.reasons.length ? `${s.name} (${s.reasons.join(', ')})` : s.name
            )
          : [],
        crossReferences: crossCtx ? crossCtx.crossReferences : [],
        respondInKind: state.prefs.respondInKind !== false,
        sendDocs: includeDocs,
        docExcerpts,
        caseId: activeCase?.id,
        caseTitle: activeCase?.title,
        caseQuestion: activeCase?.question,
        referenceAssetId: selectedRefAssetId || undefined,
        referenceAuthorized,
      });
      setState(res.state);
      setChatInput('');
      if (res.reply?.imageAttachment) {
        setSelectedRefAssetId('');
        await refreshMediaContext();
        window.dispatchEvent(new CustomEvent('scavenger-media-updated'));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Chat failed.');
    } finally {
      setIsChatting(false);
    }
  };

  const handleSendTutor = async () => {
    if (!tutorInput.trim() || !state) return;
    setIsTutoring(true);
    setErrorMsg(null);
    try {
      const msgText = tutorInput.trim();
      const learnEnabled = state.prefs.learnFromScripts !== false;
      const includeDocs = state.prefs.sendDocs !== false;
      const docExcerpts = includeDocs
        ? activeCase.docs.slice(0, 4).map((d) => ({ title: d.title, excerpt: d.text.slice(0, 600) }))
        : [];
      const recentTutorMsgs = state.tutorMsgs
        .filter((m) => m.role === 'user')
        .slice(-4)
        .map((m) => m.text);

      const crossCtx = learnEnabled
        ? buildCrossReferencedChatContext({
            query: msgText,
            recentMessages: recentTutorMsgs,
            docs: studio.documents,
            profilesByDocId: studio.profilesByDocId,
            crossSource: crossSourceProfile,
            extraDocs: includeDocs ? activeCase.docs : [],
            glossary: state.glossary,
            learnedExpressions: state.learnedExpressions,
          })
        : null;

      const res = await runAdreTutorApi({
        message: msgText,
        level: state.prefs.tutorLevel,
        discipline: state.prefs.tutorDiscipline,
        replyRuleVersion: state.prefs.replyRuleVersion || 'v1',
        languageContextSummary: crossCtx ? crossCtx.contextText : undefined,
        matchedReferences: crossCtx
          ? crossCtx.matchedReferences.slice(0, 4).map((m) => ({
              sourceName: m.sourceName,
              snippet: m.snippet,
            }))
          : [],
        selectedScripts: crossCtx
          ? crossCtx.selectedScripts.map((s) =>
              s.reasons.length ? `${s.name} (${s.reasons.join(', ')})` : s.name
            )
          : [],
        crossReferences: crossCtx ? crossCtx.crossReferences : [],
        respondInKind: state.prefs.respondInKind !== false,
        sendDocs: includeDocs,
        docExcerpts,
      });
      setState(res.state);
      setTutorInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Tutor query failed.');
    } finally {
      setIsTutoring(false);
    }
  };

  const handleExportSpeakerCard = () => {
    if (!state) return;
    const candidates = state.glossary.filter((g) => !g.verified).slice(0, 3);
    const sample = candidates.length > 0 ? candidates : state.glossary.slice(0, 3);
    downloadJson(
      {
        schema: 'scavenger.adre.ask-a-speaker-card.v1',
        exportedAt: new Date().toISOString(),
        instructions:
          'Share these 1-3 short phrases with a competent native/everyday speaker. Fill verified=true and correct "tr" or "registerTag" only if confirmed.',
        sentences: sample.map((g) => ({
          id: g.id,
          lang: g.lang,
          orig: g.orig,
          currentDraftTranslation: g.tr,
          registerTag: g.registerTag || 'Not sure',
          toneLabel: g.toneLabel || '',
          speakerCorrection: '',
          verified: g.verified,
        })),
      },
      'adre_ask_a_speaker_3sentence_card.json'
    );
  };

  const handleImportSpeakerCard = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const items = Array.isArray(parsed?.sentences) ? parsed.sentences : [];
      if (items.length === 0) {
        setErrorMsg('No sentences found inside Ask-a-Speaker card JSON.');
        return;
      }
      let latestState = state;
      for (const s of items) {
        const orig = String(s.orig || '').trim();
        const tr = String(s.speakerCorrection || s.currentDraftTranslation || '').trim();
        if (!orig || !tr) continue;
        const res = await adreGlossaryActionApi({
          action: 'add',
          lang: String(s.lang || 'Other'),
          orig,
          tr,
          conf: s.verified ? 'high' : 'low',
          registerTag: s.registerTag || 'Not sure',
          toneLabel: s.toneLabel || 'Speaker Card Review',
          verified: Boolean(s.verified),
        });
        latestState = res.state;
      }
      if (latestState) setState(latestState);
      setInfoBanner(`Imported ${items.length} Ask-a-Speaker card sentence(s) into Glossary.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to parse Ask-a-Speaker card JSON.');
    }
  };

  const activeConvo = state?.convos.find((c) => c.id === state.activeConvoId) || state?.convos[0];
  const filteredSources = (state?.sources || []).filter((s) => {
    if (zoneFilter === 'zone1') return s.zone.startsWith('Zone 1');
    if (zoneFilter === 'zone2') return s.zone.startsWith('Zone 2');
    return true;
  });
  const unreadAlerts = state?.alerts.filter((a) => !a.read).length || 0;
  const viewedDoc = viewTextDocId ? studio.documents.find((d) => d.id === viewTextDocId) || null : null;

  if (loading && !state) {
    return (
      <div className="p-8 text-center text-xs text-stone-500 dark:text-zinc-400">
        Loading ADRE Studio, PDF Engine &amp; Forage Workspace...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header & Sub-Navigation */}
      <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900 dark:text-zinc-100">
              ADRE Studio — Narrative Learning, Safety Gate &amp; Forage Engine
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400 mt-1">
              Uploads and extracts PDFs &amp; scripts offline with PDF.js, checks every text through Safety Gate (v1), builds source-attributed narrative profiles separate from SCAV evidence, and powers Andre Tutor &amp; ADRE Chat.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-semibold text-blue-800 dark:text-blue-200 self-start">
            {subTab === 'studio' && (
              <>
                <Layers className="w-3.5 h-3.5" />
                Narrative Studio ({studio.documents.length})
              </>
            )}
            {subTab === 'forage' && (
              <>
                <Search className="w-3.5 h-3.5" />
                ADRE Forage
              </>
            )}
            {subTab === 'tutor' && (
              <>
                <GraduationCap className="w-3.5 h-3.5" />
                Andre Tutor
              </>
            )}
            {subTab === 'chat' && (
              <>
                <MessageSquare className="w-3.5 h-3.5" />
                ADRE Chat
              </>
            )}
            {subTab === 'status' && (
              <>
                <BookOpen className="w-3.5 h-3.5" />
                Status &amp; Glossary ({unreadAlerts})
              </>
            )}
          </div>
        </div>

        {/* Honest Safety Gate & Persistence Notice */}
        <div className="p-3 rounded-md border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
          <div>
            <strong>Safety Gate:</strong> {ADRE_SAFETY_GATE_NOTICE}
          </div>
        </div>

        {infoBanner && (
          <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-md text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between gap-2">
            <span>{infoBanner}</span>
            <button type="button" onClick={() => setInfoBanner(null)} className="text-[11px] underline">
              Dismiss
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-md text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="text-[11px] underline">
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* 0. NARRATIVE LEARNING STUDIO & PDF LIBRARY */}
      {subTab === 'studio' && (
        <div className="space-y-6">
          {/* Upload & Drop Zone */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.length) void processFiles(e.dataTransfer.files);
            }}
            className={`p-6 bg-white dark:bg-zinc-900 border-2 border-dashed rounded-lg space-y-3 transition-colors ${
              dragActive
                ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                : 'border-stone-300 dark:border-zinc-700'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-blue-600" />
                  Upload Books, PDFs, Spreadsheets &amp; Documents
                </h3>
                <p className="text-xs text-stone-500 dark:text-zinc-400 mt-1">
                  Supported: <code>.pdf</code>, <code>.xlsx</code>, <code>.docx</code>, <code>.pptx</code>, <code>.txt</code>, <code>.md</code>, <code>.srt</code>, <code>.vtt</code>, <code>.fountain</code>, <code>.fdx</code>, <code>.json</code>, <code>.html</code>, <code>.csv</code>. Audio (<code>.mp3</code>) belongs in <strong>Audio Intelligence</strong>; re-save old <code>.xls</code> files as <code>.xlsx</code> or <code>.csv</code>. Stored locally in{' '}
                  <strong>{storageBackend === 'indexeddb' ? 'IndexedDB' : 'localStorage fallback'}</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.xlsx,.docx,.pptx,.txt,.md,.markdown,.srt,.vtt,.csv,.json,.html,.htm,.fountain,.fdx"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) void processFiles(e.target.files);
                  }}
                />
                <button
                  type="button"
                  disabled={isProcessingUpload}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {isProcessingUpload ? 'Extracting...' : 'Choose Files'}
                </button>
                {readyDocs.length > 0 && (
                  <button
                    type="button"
                    disabled={isAnalyzingAll}
                    onClick={() => void handleAnalyzeAllReadyScripts()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-blue-600 text-blue-700 dark:text-blue-300 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/30 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isAnalyzingAll ? 'AI Learning All...' : `AI Deep Learn All (${readyDocs.length})`}
                  </button>
                )}
              </div>
            </div>
          </section>

          {readyDocs.length > 0 && (
            <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="text-emerald-900 dark:text-emerald-200">
                <strong>All {readyDocs.length} Document(s) Active Together:</strong> ADRE cross-references your library automatically and replies in plain, natural conversation (no screenplay format unless you ask).
              </div>
              <button
                type="button"
                onClick={() => changeSubTab('chat')}
                className="px-3 py-1.5 bg-emerald-700 text-white rounded font-semibold hover:bg-emerald-800 shrink-0 min-h-[40px]"
              >
                Open ADRE Chat →
              </button>
            </div>
          )}

          {/* Document Library + Active Profile Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Document Library (Left 5 cols) */}
            <section className="lg:col-span-5 p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600" />
                  Document Library ({studio.documents.length})
                </h3>
                {studio.documents.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {libraryHealth.dupIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRemoveDuplicates}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 rounded hover:bg-amber-50 dark:hover:bg-amber-950/30"
                      >
                        Remove Duplicates ({libraryHealth.dupIds.length})
                      </button>
                    )}
                    {libraryHealth.corruptIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCleanCorrupted}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-orange-300 dark:border-orange-800 text-orange-800 dark:text-orange-300 rounded hover:bg-orange-50 dark:hover:bg-orange-950/30"
                      >
                        Clean Unreadable ({libraryHealth.corruptIds.length})
                      </button>
                    )}
                    {!confirmClearAll ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3 h-3" /> Clear All
                      </button>
                    ) : (
                      <div className="flex items-center gap-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => void handleClearAllStudio()}
                          className="px-2 py-1 bg-red-600 text-white rounded font-medium"
                        >
                          Confirm Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="px-2 py-1 border border-stone-300 dark:border-zinc-700 rounded"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {(libraryHealth.dupIds.length > 0 || libraryHealth.corruptIds.length > 0) && (
                <div className="p-2.5 rounded border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/25 text-[11px] text-amber-900 dark:text-amber-200">
                  {libraryHealth.dupIds.length > 0 && (
                    <div>Found {libraryHealth.dupIds.length} duplicate entry/entries in your library.</div>
                  )}
                  {libraryHealth.corruptIds.length > 0 && (
                    <div>
                      Found {libraryHealth.corruptIds.length} unreadable file(s) from an older import (.mp3, legacy .xls, or binary .xlsx). Tap <strong>Clean Unreadable</strong>, then re-upload <code>.xlsx</code> files to extract clean text.
                    </div>
                  )}
                </div>
              )}

              {studio.documents.length > 0 && (
                <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                  Every ready document below is active automatically in Chat &amp; Tutor. Click <strong>Inspect Notes</strong> to view its notes on the right.
                </p>
              )}

              {studio.documents.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-zinc-400 py-6 text-center border border-stone-200 dark:border-zinc-800 rounded-md">
                  No documents yet. Upload one to start.
                </p>
              ) : (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {studio.documents.map((doc) => {
                    const isInspecting = studio.activeDocId === doc.id;
                    const statusBadgeClass =
                      doc.status === 'ready'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : doc.status === 'ocr_needed' || doc.status === 'waiting'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                          : doc.status === 'failed'
                            ? 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                            : 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300';

                    return (
                      <div
                        key={doc.id}
                        className={`p-3 rounded-md border text-xs space-y-2 ${
                          isInspecting
                            ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                            : 'border-stone-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-950/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-stone-900 dark:text-zinc-100 break-all">
                            {doc.name}
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${statusBadgeClass}`}>
                            {doc.status.replace('_', ' ')}
                          </span>
                        </div>

                        <div className="text-[11px] text-stone-500 dark:text-zinc-400 font-mono-tabular">
                          {doc.format} · {formatBytes(doc.sizeBytes)} · {doc.pageCount || 0} pg ·{' '}
                          {doc.safetyStatus === 'safety_ok' ? 'safety ok' : doc.safetyStatus}
                        </div>

                        <div className="text-[11px] text-stone-600 dark:text-zinc-300">
                          {doc.progressLabel}
                        </div>

                        {(doc.safetyReason && doc.safetyStatus === 'waiting') && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded">
                            {doc.safetyReason}
                          </div>
                        )}

                        {doc.errorMsg && (
                          <div className="text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 p-2 rounded">
                            {doc.errorMsg}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {doc.extractedText && (
                            <button
                              type="button"
                              onClick={() => setViewTextDocId(doc.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-white dark:hover:bg-zinc-900"
                            >
                              <Eye className="w-3 h-3" /> View Text
                            </button>
                          )}
                          {doc.status === 'ready' && (
                            <button
                              type="button"
                              onClick={() =>
                                commitStudio((prev) => ({
                                  ...prev,
                                  activeDocId:
                                    prev.activeDocId === doc.id && readyDocs.length >= 2
                                      ? 'all_cross_source'
                                      : doc.id,
                                }))
                              }
                              className={`px-2 py-1 rounded border ${
                                isInspecting
                                  ? 'bg-blue-700 text-white border-blue-700'
                                  : 'border-stone-300 dark:border-zinc-700 hover:bg-white dark:hover:bg-zinc-900'
                              }`}
                            >
                              {isInspecting ? 'Inspecting' : 'Inspect Notes'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleReprocessDoc(doc)}
                            className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-white dark:hover:bg-zinc-900"
                            title={
                              doc.hasInMemorySource
                                ? 'Reprocess from uploaded file'
                                : 'Re-evaluate stored text (re-upload original file for fresh PDF bytes)'
                            }
                          >
                            <RefreshCw className="w-3 h-3" /> Reprocess
                          </button>

                          {confirmRemoveId !== doc.id ? (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(doc.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="w-3 h-3" /> Remove
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleRemoveDoc(doc)}
                                className="px-2 py-1 bg-red-600 text-white rounded"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(null)}
                                className="px-2 py-1 border border-stone-300 dark:border-zinc-700 rounded"
                              >
                                Cancel
                              </button>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Active Narrative Profile / Cross-Source View (Right 7 cols) */}
            <section className="lg:col-span-7 p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                  Learned Narrative Profile (Non-Evidence Observations)
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {crossSourceProfile && (
                    <button
                      type="button"
                      onClick={() =>
                        commitStudio((prev) => ({
                          ...prev,
                          activeDocId:
                            prev.activeDocId === 'all_cross_source'
                              ? readyDocs[0]?.id || null
                              : 'all_cross_source',
                        }))
                      }
                      className={`px-2.5 py-1 rounded border font-medium ${
                        studio.activeDocId === 'all_cross_source'
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'border-stone-300 dark:border-zinc-700'
                      }`}
                    >
                      Cross-Referenced All ({crossSourceProfile.sourceCount})
                    </button>
                  )}
                  {(studio.activeDocId === 'all_cross_source' && crossSourceProfile) ||
                  activeSingleProfile ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (studio.activeDocId === 'all_cross_source' && crossSourceProfile) {
                          downloadJson(crossSourceProfile, 'adre_cross_source_profile.json');
                        } else if (activeSingleProfile) {
                          const slug = activeSingleProfile.sourceName
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '_');
                          downloadJson(activeSingleProfile, `${slug}_profile.json`);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                    >
                      <Download className="w-3 h-3" /> Export Profile JSON
                    </button>
                  ) : null}
                </div>
              </div>

              {studio.activeDocId === 'all_cross_source' && crossSourceProfile ? (
                <div className="space-y-4 text-xs">
                  <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-md">
                    <div className="font-semibold text-blue-900 dark:text-blue-200">
                      Cross-Referenced Across {crossSourceProfile.sourceCount} Clean Document(s)
                    </div>
                    <div className="text-blue-800 dark:text-blue-300 mt-1">
                      Sources: {crossSourceProfile.sourceNames.join(', ')}
                    </div>
                  </div>

                  {crossSourceProfile.totalScenesAcrossSources >= 3 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <div className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                        <div className="text-[11px] text-stone-500">Total Scene Headings</div>
                        <div className="text-base font-bold font-mono-tabular">
                          {crossSourceProfile.totalScenesAcrossSources}
                        </div>
                      </div>
                      <div className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                        <div className="text-[11px] text-stone-500">Dialogue Turns</div>
                        <div className="text-base font-bold font-mono-tabular">
                          {crossSourceProfile.totalDialogueTurnsAcrossSources}
                        </div>
                      </div>
                      <div className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                        <div className="text-[11px] text-stone-500">Registers</div>
                        <div className="text-[11px] font-medium mt-0.5">
                          {Object.entries(crossSourceProfile.registerBreakdown)
                            .map(([k, v]) => `${k.replace('_', ' ')} (${v})`)
                            .join(', ')}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="font-semibold text-stone-800 dark:text-zinc-200">
                      Shared &amp; Recurring Themes (Source-Attributed)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {crossSourceProfile.sharedThemes.map((t) => (
                        <span
                          key={t.theme}
                          className="px-2 py-1 rounded bg-stone-100 dark:bg-zinc-800 text-stone-800 dark:text-zinc-200"
                          title={`Appears in: ${t.sources.join(', ')}`}
                        >
                          {t.theme} · {t.docCount}/{crossSourceProfile.sourceCount}
                        </span>
                      ))}
                    </div>
                  </div>

                  {crossSourceProfile.combinedPhrases && crossSourceProfile.combinedPhrases.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-semibold text-stone-800 dark:text-zinc-200">
                        Learned Idioms &amp; Recurring Script Phrases (Combined)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {crossSourceProfile.combinedPhrases.slice(0, 14).map((p) => (
                          <span
                            key={p.phrase}
                            className="px-2 py-1 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300"
                            title={`Found in: ${p.sources.join(', ')}`}
                          >
                            &ldquo;{p.phrase}&rdquo; ({p.totalCount})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {crossSourceProfile.combinedReferences && crossSourceProfile.combinedReferences.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-semibold text-stone-800 dark:text-zinc-200">
                        References Detected Across Scripts (Shared Context)
                      </div>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {crossSourceProfile.combinedReferences.slice(0, 10).map((r) => (
                          <div key={r.term} className="p-2 border border-stone-200 dark:border-zinc-800 rounded">
                            <span className="font-semibold">{r.term}</span>{' '}
                            <span className="text-[11px] text-stone-500">({r.sources.join(', ')})</span>
                            <div className="text-[11px] text-stone-600 dark:text-zinc-400 italic mt-0.5">
                              &ldquo;{r.sampleLine}&rdquo;
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {crossSourceProfile.totalScenesAcrossSources >= 3 && crossSourceProfile.sharedSpeakers.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-semibold text-stone-800 dark:text-zinc-200">
                        Speakers Across Script Sources
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {crossSourceProfile.sharedSpeakers.slice(0, 10).map((sp) => (
                          <div
                            key={sp.speaker}
                            className="p-2 border border-stone-200 dark:border-zinc-800 rounded flex justify-between gap-2"
                          >
                            <span className="font-medium">{sp.speaker}</span>
                            <span className="text-stone-500 font-mono-tabular">
                              {sp.totalTurns} turns · {sp.sources.join(', ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : activeSingleProfile ? (
                <div className="space-y-4 text-xs">
                  <div className="p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-stone-900 dark:text-zinc-100">
                        Source: {activeSingleProfile.sourceName} ({activeSingleProfile.sourceFormat})
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono-tabular mt-0.5">
                        {activeSingleProfile.pageCount} page/section(s) · Ingested{' '}
                        {activeSingleProfile.ingestedAt.slice(0, 19).replace('T', ' ')} · Built{' '}
                        {activeSingleProfile.builtAt.slice(11, 19)}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={analyzingDocId === activeSingleProfile.docId}
                        onClick={() => {
                          const doc = studio.documents.find((d) => d.id === activeSingleProfile.docId);
                          if (doc) void handleAnalyzeScriptLanguage(doc);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-700 text-white font-semibold hover:bg-blue-800 disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {analyzingDocId === activeSingleProfile.docId
                          ? 'AI Learning Script...'
                          : activeSingleProfile.aiDeepNotes
                            ? 'Refresh AI Deep Learn'
                            : 'AI Deep Learn References & Tone'}
                      </button>
                      <button
                        type="button"
                        onClick={() => changeSubTab('chat')}
                        className="px-2.5 py-1.5 rounded border border-stone-300 dark:border-zinc-700 hover:bg-white dark:hover:bg-zinc-900 min-h-[36px]"
                      >
                        Chat With This Style →
                      </button>
                    </div>
                  </div>

                  {activeSingleProfile.aiDeepNotes && (
                    <div className="p-3.5 rounded-md border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          AI Deep Language, Reference &amp; Voice Notes
                        </span>
                        <span className="text-[10px] font-mono-tabular text-blue-700 dark:text-blue-300">
                          {activeSingleProfile.aiDeepNotes.providerLabel}
                        </span>
                      </div>
                      <p className="text-stone-800 dark:text-zinc-200">
                        {activeSingleProfile.aiDeepNotes.styleVoiceSummary}
                      </p>
                      {activeSingleProfile.aiDeepNotes.references.length > 0 && (
                        <div className="space-y-1">
                          <div className="font-semibold text-[11px]">Decoded References:</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {activeSingleProfile.aiDeepNotes.references.map((r, idx) => (
                              <div
                                key={idx}
                                className="p-2 bg-white dark:bg-zinc-900 rounded border border-blue-100 dark:border-blue-900/50"
                              >
                                <span className="font-semibold">{r.ref}:</span> {r.meaningInContext}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {activeSingleProfile.aiDeepNotes.idiomsAndSlang.length > 0 && (
                        <div className="space-y-1">
                          <div className="font-semibold text-[11px]">Idioms &amp; Local Nuance:</div>
                          <div className="flex flex-wrap gap-1.5">
                            {activeSingleProfile.aiDeepNotes.idiomsAndSlang.map((e, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-blue-100 dark:border-blue-900/50"
                              >
                                <strong>&ldquo;{e.expr}&rdquo;</strong> — {e.nuance}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {activeSingleProfile.aiDeepNotes.responseGuidelines.length > 0 && (
                        <div className="space-y-1">
                          <div className="font-semibold text-[11px]">How ADRE Responds In Kind:</div>
                          <ul className="list-disc pl-4 space-y-0.5 text-stone-700 dark:text-zinc-300">
                            {activeSingleProfile.aiDeepNotes.responseGuidelines.map((g, idx) => (
                              <li key={idx}>{g}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                      <div className="text-[11px] text-stone-500">Words</div>
                      <div className="text-base font-bold font-mono-tabular">
                        {activeSingleProfile.wordCount}
                      </div>
                    </div>
                    <div className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                      <div className="text-[11px] text-stone-500">Sentences</div>
                      <div className="text-base font-bold font-mono-tabular">
                        {activeSingleProfile.sentenceCount}
                      </div>
                    </div>
                    <div className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                      <div className="text-[11px] text-stone-500">Pages / Sections</div>
                      <div className="text-base font-bold font-mono-tabular">
                        {activeSingleProfile.pageCount}
                      </div>
                    </div>
                    <div className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                      <div className="text-[11px] text-stone-500">Register</div>
                      <div className="text-[11px] font-semibold mt-1">
                        {activeSingleProfile.registerClassification.replace('_', ' ')}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded space-y-1.5">
                      <div className="font-semibold">Tone &amp; Structure Signals</div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeSingleProfile.toneSignals.map((sig) => (
                          <span
                            key={sig}
                            className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300"
                          >
                            {sig.replace(/_/g, ' ')}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="p-3 border border-stone-200 dark:border-zinc-800 rounded space-y-1.5">
                      <div className="font-semibold">Recurring Idioms &amp; Phrases</div>
                      <div className="flex flex-wrap gap-1.5">
                        {!activeSingleProfile.recurringPhrases?.length ? (
                          <span className="text-stone-500">None repeated yet</span>
                        ) : (
                          activeSingleProfile.recurringPhrases.slice(0, 12).map((p) => (
                            <span
                              key={p.phrase}
                              className="px-2 py-0.5 rounded bg-stone-100 dark:bg-zinc-800"
                            >
                              &ldquo;{p.phrase}&rdquo; ({p.count})
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {activeSingleProfile.namedReferences && activeSingleProfile.namedReferences.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold">
                        References Detected in Script ({activeSingleProfile.namedReferences.length})
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                        {activeSingleProfile.namedReferences.slice(0, 10).map((r) => (
                          <div
                            key={r.term}
                            className="p-2 border border-stone-200 dark:border-zinc-800 rounded flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold">{r.term}</span>{' '}
                              <span className="text-[11px] text-stone-500">({r.count}x)</span>
                              <div className="text-[11px] text-stone-500 truncate">
                                &ldquo;{r.sampleLine}&rdquo;
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleSaveLearnedExpression(
                                  r.term,
                                  `Reference from ${activeSingleProfile.sourceName}: "${r.sampleLine}"`,
                                  activeSingleProfile.sourceName
                                )
                              }
                              className="px-2 py-1 text-[10px] border border-stone-300 dark:border-zinc-700 rounded shrink-0 hover:bg-stone-50 dark:hover:bg-zinc-800"
                            >
                              + Save Ref
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeSingleProfile.dialogueCadenceSamples && activeSingleProfile.dialogueCadenceSamples.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold">Cadence &amp; Phrasing Samples Learned</div>
                      <div className="max-h-32 overflow-y-auto p-2 bg-stone-50 dark:bg-zinc-950 rounded border border-stone-200 dark:border-zinc-800 space-y-1 text-[11px]">
                        {activeSingleProfile.dialogueCadenceSamples.slice(0, 6).map((s, idx) => (
                          <div key={idx}>
                            {s.speaker ? <strong className="text-blue-700 dark:text-blue-400">{s.speaker}: </strong> : null}
                            &ldquo;{s.line}&rdquo;
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeSingleProfile.registerClassification === 'dramatic_screenplay' && activeSingleProfile.speakers.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold">Detected Speakers ({activeSingleProfile.speakers.length})</div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeSingleProfile.speakers.slice(0, 12).map((sp) => (
                          <span
                            key={sp.name}
                            className="px-2 py-0.5 rounded border border-stone-200 dark:border-zinc-800 font-mono-tabular"
                          >
                            {sp.name}: {sp.turns}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeSingleProfile.registerClassification === 'dramatic_screenplay' && activeSingleProfile.sceneHeadings.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold">Scene Headings Preview</div>
                      <div className="max-h-28 overflow-y-auto p-2 bg-stone-50 dark:bg-zinc-950 rounded border border-stone-200 dark:border-zinc-800 font-mono text-[11px] space-y-0.5">
                        {activeSingleProfile.sceneHeadings.slice(0, 10).map((sc) => (
                          <div key={sc}>{sc}</div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="font-semibold">Observations vs Uncertainty (Not SCAV Case Evidence)</div>
                    {activeSingleProfile.observations.map((obs, idx) => (
                      <div
                        key={idx}
                        className={`p-2.5 rounded border-l-4 ${
                          obs.kind === 'uncertainty'
                            ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20'
                            : 'border-blue-600 bg-stone-50 dark:bg-zinc-950'
                        }`}
                      >
                        <div className="font-semibold uppercase text-[10px] text-stone-500">
                          {obs.kind} · {obs.sourceRef}
                        </div>
                        <div className="mt-0.5 text-stone-800 dark:text-zinc-200">{obs.text}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-stone-500 dark:text-zinc-400 py-8 text-center border border-stone-200 dark:border-zinc-800 rounded-md">
                  No profile yet — upload and process a safe document first.
                </p>
              )}
            </section>
          </div>

          {/* Extracted Text Modal */}
          {viewedDoc && (
            <section className="p-5 bg-white dark:bg-zinc-900 border-2 border-blue-600 rounded-lg space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                    Extracted Text — {viewedDoc.name}
                  </h4>
                  <div className="text-[11px] text-stone-500 font-mono-tabular">
                    {viewedDoc.pageCount} page/section(s) · {viewedDoc.charCount} characters ·{' '}
                    {viewedDoc.safetyStatus}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewTextDocId(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                >
                  <X className="w-3.5 h-3.5" /> Close Text
                </button>
              </div>
              <pre className="max-h-96 overflow-y-auto p-3 text-xs bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded whitespace-pre-wrap font-mono">
                {viewedDoc.extractedText || '[No extracted text]'}
              </pre>
            </section>
          )}

          {/* Learning History Panel */}
          <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                <History className="w-4 h-4 text-blue-600" />
                Learning History ({studio.history.length})
              </h3>
            </div>
            {studio.history.length === 0 ? (
              <p className="text-xs text-stone-500">No learning or ingestion history recorded yet.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1 text-xs">
                {studio.history.map((h) => {
                  const borderCls =
                    h.level === 'error'
                      ? 'border-l-4 border-red-500 bg-red-50/40 dark:bg-red-950/20'
                      : h.level === 'warning'
                        ? 'border-l-4 border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-l-4 border-blue-600 bg-stone-50 dark:bg-zinc-950';
                  return (
                    <div key={h.id} className={`p-2.5 rounded ${borderCls}`}>
                      <div className="flex justify-between text-[11px] font-mono-tabular text-stone-500">
                        <span className="uppercase font-semibold">
                          {h.action}
                          {h.docName ? ` · ${h.docName}` : ''}
                        </span>
                        <span>{h.at.slice(0, 19).replace('T', ' ')}</span>
                      </div>
                      <div className="text-stone-800 dark:text-zinc-200 mt-0.5">{h.detail}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 1. ADRE FORAGE */}
      {subTab === 'forage' && state && (
        <div className="space-y-5">
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
              Public Metadata Forage (Zone 1 Reusable vs Zone 2 Copyright Quarantine)
            </h3>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              Catalog hits are logged strictly as <strong>unverified metadata leads</strong>. Works without public-domain, CC0, or CC-BY licence strings are isolated into Zone 2 quarantine.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={forageTopic}
                onChange={(e) => setForageTopic(e.target.value)}
                placeholder="Enter topic, historical work, policy, or screenplay keyword..."
                className="flex-1 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <button
                type="button"
                disabled={isForaging || !forageTopic.trim()}
                onClick={() => void handleForage()}
                className="px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                {isForaging ? 'Foraging Catalogues...' : 'Forage Now'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedAdapters(['gutendex', 'ia']);
                  if (!forageTopic.trim()) setForageTopic('screenplay');
                }}
                className="px-3 py-2 text-xs font-medium border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                Screenplay Preset (PD)
              </button>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-stone-700 dark:text-zinc-300">
              {ADAPTER_OPTIONS.map((ad) => (
                <label key={ad.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedAdapters.includes(ad.id)}
                    onChange={(e) => {
                      setSelectedAdapters((prev) =>
                        e.target.checked ? [...prev, ad.id] : prev.filter((x) => x !== ad.id)
                      );
                    }}
                  />
                  {ad.label}
                </label>
              ))}
            </div>
          </section>

          {state.jobs.length > 0 && (
            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-2">
              <div className="text-xs font-semibold text-stone-900 dark:text-zinc-100">
                Recent Forage Jobs ({state.jobs.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {state.jobs.slice(0, 6).map((j) => (
                  <div
                    key={j.id}
                    className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded flex justify-between items-center gap-2"
                  >
                    <div>
                      <div className="font-medium text-stone-800 dark:text-zinc-200">
                        {j.topic} ({j.status})
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono-tabular">
                        Scanned {j.found} · Added {j.added} · {j.adapters.join(', ')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                ADRE Source Register ({filteredSources.length})
              </div>
              <div className="flex items-center gap-2 text-xs">
                {(['all', 'zone1', 'zone2'] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoneFilter(z)}
                    className={`px-2.5 py-1 rounded border ${
                      zoneFilter === z
                        ? 'bg-stone-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'border-stone-300 dark:border-zinc-700'
                    }`}
                  >
                    {z === 'all' ? 'All Zones' : z === 'zone1' ? 'Zone 1 Reusable' : 'Zone 2 Quarantine'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    downloadJson(
                      { schema: 'scavenger.adre.source-register', sources: state.sources },
                      'adre_source_register.json'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded"
                >
                  <Download className="w-3 h-3" /> Export Register JSON
                </button>
              </div>
            </div>

            {filteredSources.length === 0 ? (
              <p className="text-xs text-stone-500">
                No source leads foraged yet. Enter a topic above to run live catalogue harvesting.
              </p>
            ) : (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800">
                {filteredSources.slice(0, 50).map((s) => {
                  const isZone1 = s.zone.startsWith('Zone 1');
                  return (
                    <div
                      key={s.id}
                      className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-stone-900 dark:text-zinc-100">
                            {s.title}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              isZone1
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {s.zone}
                          </span>
                        </div>
                        <div className="text-stone-500 dark:text-zinc-400">
                          {s.origin} · {s.cls} · {s.access} · {s.status} ({s.retrieval})
                        </div>
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-blue-400 hover:underline break-all"
                        >
                          {s.url}
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => promoteLeadToSources(s)}
                        className="px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800 shrink-0"
                      >
                        Add Lead to Case Sources →
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2. ANDRE TUTOR */}
      {subTab === 'tutor' && state && (
        <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-5">
          <div className="p-3.5 rounded-md border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <span>
              <strong>Educational Information Only:</strong> Andre explains academic concepts and quizzes you at your chosen level. Harm Gate v1, emergency redirects, and Reply Rule v1 (clean gentle restatement without grammar scolding) are active.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs items-end">
            <div>
              <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                Study Level
              </label>
              <select
                value={state.prefs.tutorLevel}
                onChange={async (e) => {
                  const res = await updateAdrePrefsApi({ tutorLevel: e.target.value });
                  setState(res.state);
                }}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {ADRE_STUDY_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                Academic Discipline
              </label>
              <select
                value={state.prefs.tutorDiscipline}
                onChange={async (e) => {
                  const res = await updateAdrePrefsApi({ tutorDiscipline: e.target.value });
                  setState(res.state);
                }}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {ADRE_DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                Reply Rule (Clean Restatement)
              </label>
              <select
                value={state.prefs.replyRuleVersion || 'v1'}
                onChange={async (e) => {
                  const res = await updateAdrePrefsApi({
                    replyRuleVersion: e.target.value as 'v1' | 'off',
                  });
                  setState(res.state);
                }}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                <option value="v1">Reply Rule v1 (Active — gentle restatement)</option>
                <option value="off">Off</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md">
            {state.tutorMsgs.length === 0 ? (
              <p className="text-xs text-stone-500">
                Ask Andre to explain a concept, set a quiz question, or walk through a study problem.
              </p>
            ) : (
              state.tutorMsgs.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-md text-xs ${
                    m.role === 'user'
                      ? 'bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900'
                      : m.safetyKind
                        ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex justify-between items-center font-semibold mb-1 text-[11px] text-stone-500 gap-2">
                    <span>{m.role === 'user' ? 'Learner' : `Andre (${m.provider || 'Tutor'})`}</span>
                    <div className="flex items-center gap-2">
                      {m.role === 'assistant' && speechSynthSupported && (
                        <button
                          type="button"
                          onClick={() => handleReadAloud(m.id, m.text)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-stone-300 dark:border-zinc-700 text-[10px]"
                        >
                          {speakingMsgId === m.id ? (
                            <>
                              <VolumeX className="w-3 h-3" /> Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" /> Read Aloud
                            </>
                          )}
                        </button>
                      )}
                      <span className="font-mono-tabular">{m.at.slice(11, 19)}</span>
                    </div>
                  </div>
                  <div className="whitespace-pre-wrap text-stone-800 dark:text-zinc-200">{m.text}</div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={tutorInput}
              onChange={(e) => setTutorInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendTutor();
                }
              }}
              placeholder="Ask a study question, or type: quiz me on linear equations"
              className="flex-1 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            {speechRecSupported && (
              <button
                type="button"
                onClick={() => handleToggleVoiceInput('tutor')}
                className={`inline-flex items-center gap-1 px-3 py-2 text-xs rounded-md border ${
                  listeningTarget === 'tutor'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'border-stone-300 dark:border-zinc-700'
                }`}
                title="Voice input"
              >
                {listeningTarget === 'tutor' ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" /> Listening...
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" /> Mic
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              disabled={isTutoring || !tutorInput.trim()}
              onClick={() => void handleSendTutor()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {isTutoring ? 'Thinking...' : 'Ask Tutor'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await runAdreTutorApi({ action: 'clear' });
                setState(res.state);
              }}
              className="px-3 py-2 text-xs border border-stone-300 dark:border-zinc-700 rounded-md"
            >
              Clear Thread
            </button>
          </div>

          <div className="pt-4 border-t border-stone-200 dark:border-zinc-800">
            <AcademyCloneWorkbench
              defaultTool="andre_tutor"
              defaultLevel={mapAdreLevelToStudyLevel(state.prefs.tutorLevel)}
              defaultDisciplineName={state.prefs.tutorDiscipline}
              lockedTool
              lockedDiscipline
              compact
              onAskTutor={(prompt) => setTutorInput(prompt)}
            />
          </div>
        </section>
      )}

      {/* 3. ADRE CHAT */}
      {subTab === 'chat' && state && (
        <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-medium text-stone-600 dark:text-zinc-400 shrink-0">
                Conversation:
              </span>
              <select
                value={activeConvo?.id || ''}
                onChange={async (e) => {
                  const res = await adreConvoActionApi('select', { convoId: e.target.value });
                  setState(res.state);
                }}
                className="px-2.5 py-1.5 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {state.convos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={async () => {
                  const res = await adreConvoActionApi('create');
                  setState(res.state);
                }}
                className="px-2 py-1.5 border border-stone-300 dark:border-zinc-700 rounded-md"
                title="New conversation"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(state.prefs.studioMode || 'auto') === 'auto' ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    <strong>Style: Auto</strong> — picks up tone, pace &amp; references on its own
                  </span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200">
                  <span>
                    Manual style: <strong>{state.prefs.studioMode}</strong> ({state.prefs.adaptationIntensity ?? 65}%)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await updateAdrePrefsApi({
                        studioMode: 'auto',
                        styleManuallyOverridden: false,
                      });
                      setState(res.state);
                      setShowManualStyle(false);
                    }}
                    className="px-2 py-0.5 bg-emerald-700 text-white rounded font-semibold hover:bg-emerald-800"
                  >
                    Switch to Auto
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowManualStyle((v) => !v)}
                className="px-2.5 py-1.5 border border-stone-300 dark:border-zinc-700 rounded-md text-stone-600 dark:text-zinc-300 hover:bg-stone-50 dark:hover:bg-zinc-800"
              >
                {showManualStyle ? 'Close Customize' : 'Customize / Override'}
              </button>
            </div>
          </div>

          <div className="px-3 py-2 rounded-md bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-700 dark:text-zinc-300">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Everything Active:
              </span>
              <span>
                Scripts ({readyDocs.length}) · Case context ({activeCase.docs.length}) · Conversation memory ({state.learnedExpressions?.length || 0} phrases) · Glossary ({state.glossary.length}) · Respond in kind
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowTeachBar((v) => !v)}
              className="px-2.5 py-1 border border-blue-600 text-blue-700 dark:text-blue-300 rounded font-medium hover:bg-blue-50 dark:hover:bg-blue-950/30"
            >
              {showTeachBar ? 'Close Teach Box' : `+ Teach Phrase (${state.learnedExpressions?.length || 0})`}
            </button>
          </div>

          {showManualStyle && (
            <div className="p-3.5 rounded-md border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/70 space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                    Baseline Grounding
                  </label>
                  <select
                    value={state.prefs.personality}
                    onChange={async (e) => {
                      const res = await updateAdrePrefsApi({
                        personality: e.target.value as AdreWorkspaceClientState['prefs']['personality'],
                      });
                      setState(res.state);
                    }}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  >
                    {(['Analyst', 'Guide', 'Sentinel', 'Conversationalist'] as const).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-stone-600 dark:text-zinc-400 mb-1">
                    Style Mode
                  </label>
                  <select
                    value={state.prefs.studioMode || 'auto'}
                    onChange={async (e) => {
                      const mode = e.target.value as AdreStudioMode;
                      const res = await updateAdrePrefsApi({
                        studioMode: mode,
                        styleManuallyOverridden: mode !== 'auto',
                      });
                      setState(res.state);
                    }}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded-md"
                  >
                    {STUDIO_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-stone-600 dark:text-zinc-400">
                      Manual Adaptation ({state.prefs.adaptationIntensity ?? 65}%)
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await updateAdrePrefsApi({
                          studioMode: 'auto',
                          styleManuallyOverridden: false,
                        });
                        setState(res.state);
                        setShowManualStyle(false);
                      }}
                      className="text-[11px] text-blue-600 dark:text-blue-400 underline"
                    >
                      Use Auto (recommended)
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    disabled={(state.prefs.studioMode || 'auto') === 'auto'}
                    value={state.prefs.adaptationIntensity ?? 65}
                    onChange={async (e) => {
                      const val = Number(e.target.value);
                      setState((prev) =>
                        prev ? { ...prev, prefs: { ...prev.prefs, adaptationIntensity: val } } : prev
                      );
                      const res = await updateAdrePrefsApi({
                        adaptationIntensity: val,
                        styleManuallyOverridden: true,
                      });
                      setState(res.state);
                    }}
                    className="w-full disabled:opacity-40"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200 dark:border-zinc-800 flex flex-wrap items-center gap-4 text-stone-700 dark:text-zinc-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.prefs.learnFromScripts !== false}
                    onChange={async (e) => {
                      const res = await updateAdrePrefsApi({ learnFromScripts: e.target.checked });
                      setState(res.state);
                    }}
                  />
                  <span>Learn from scripts ({readyDocs.length})</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.prefs.learnFromConversations !== false}
                    onChange={async (e) => {
                      const res = await updateAdrePrefsApi({ learnFromConversations: e.target.checked });
                      setState(res.state);
                    }}
                  />
                  <span>Auto-learn from conversation</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.prefs.respondInKind !== false}
                    onChange={async (e) => {
                      const res = await updateAdrePrefsApi({ respondInKind: e.target.checked });
                      setState(res.state);
                    }}
                  />
                  <span>Respond in kind</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.prefs.sendDocs !== false}
                    onChange={async (e) => {
                      const res = await updateAdrePrefsApi({ sendDocs: e.target.checked });
                      setState(res.state);
                    }}
                  />
                  <span>Read SCAV case docs ({activeCase.docs.length})</span>
                </label>
              </div>
            </div>
          )}

          {showTeachBar && (
            <div className="p-3.5 rounded-md border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-2 text-xs">
              <div className="font-semibold text-blue-900 dark:text-blue-200">
                Teach ADRE an expression, slang term, or reference (works across all conversations)
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={teachExpr}
                  onChange={(e) => setTeachExpr(e.target.value)}
                  placeholder="Word, slang, or reference (e.g. 'eish', 'that Act 2 line')"
                  className="flex-1 px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded"
                />
                <input
                  value={teachNote}
                  onChange={(e) => setTeachNote(e.target.value)}
                  placeholder="Meaning / tone / when people use it"
                  className="flex-[2] px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700 rounded"
                />
                <button
                  type="button"
                  disabled={isSavingTeach || !teachExpr.trim() || !teachNote.trim()}
                  onClick={() => void handleSaveLearnedExpression()}
                  className="px-3 py-1.5 bg-blue-700 text-white rounded font-semibold disabled:opacity-50"
                >
                  {isSavingTeach ? 'Saving...' : 'Save'}
                </button>
              </div>
              {(state.learnedExpressions?.length || 0) > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {state.learnedExpressions!.slice(0, 12).map((lx) => (
                    <span
                      key={lx.id}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                    >
                      <strong>&ldquo;{lx.expr}&rdquo;</strong>: {lx.note}
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await adreLearnedExpressionApi({ action: 'remove', id: lx.id });
                          setState(res.state);
                        }}
                        className="text-stone-400 hover:text-red-600"
                        title="Remove"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-3 max-h-96 overflow-y-auto p-3 bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 rounded-md">
            {(activeConvo?.msgs || []).length === 0 ? (
              <p className="text-xs text-stone-500">
                No messages yet. ADRE automatically draws from your uploaded scripts, idioms, references, and glossary to understand your style and respond in kind.
              </p>
            ) : (
              activeConvo!.msgs.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-md text-xs ${
                    m.role === 'user'
                      ? 'bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900'
                      : m.safetyKind
                        ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex justify-between items-center font-semibold mb-1 text-[11px] text-stone-500 gap-2">
                    <span>{m.role === 'user' ? 'You' : `${m.provider || state.prefs.personality}`}</span>
                    <div className="flex items-center gap-2">
                      {m.role === 'assistant' && speechSynthSupported && (
                        <button
                          type="button"
                          onClick={() => handleReadAloud(m.id, m.text)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-stone-300 dark:border-zinc-700 text-[10px]"
                        >
                          {speakingMsgId === m.id ? (
                            <>
                              <VolumeX className="w-3 h-3" /> Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" /> Read Aloud
                            </>
                          )}
                        </button>
                      )}
                      <span className="font-mono-tabular">{m.at.slice(11, 19)}</span>
                    </div>
                  </div>
                  <div className="whitespace-pre-wrap text-stone-800 dark:text-zinc-200">{m.text}</div>
                  {m.imageUnavailableReason && !m.imageAttachment && (
                    <div className="mt-2 flex items-start gap-2 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                      <div>
                        <div className="font-semibold">Image generation unavailable / blocked</div>
                        <div className="mt-0.5">{m.imageUnavailableReason}</div>
                      </div>
                    </div>
                  )}
                  {m.imageAttachment && (
                    <ChatImageAttachmentCard
                      attachment={m.imageAttachment}
                      sourceContext="adre_chat"
                      activeCase={activeCase}
                      onUpdateCase={onUpdateCase}
                      onRefine={handleRefineChatImage}
                      onOpenInPhotoStudio={onOpenInPhotoStudio}
                      variant="light"
                    />
                  )}
                </div>
              ))
            )}
          </div>

          {/* Conversational Image & Reference Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-[11px] text-stone-700 dark:text-zinc-300">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium border ${
                  imageStatus && imageStatus.readyAdapterCount > 0
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                {imageStatus && imageStatus.readyAdapterCount > 0
                  ? `Image Engine Ready (${imageStatus.readyAdapterCount})`
                  : 'Image Adapters Unconfigured'}
              </span>

              <input
                ref={chatRefUploadRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadChatReference(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={uploadingRef}
                onClick={() => chatRefUploadRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                <Upload className="w-3 h-3" />
                {uploadingRef ? 'Uploading...' : 'Attach Reference'}
              </button>

              <select
                value={selectedRefAssetId}
                onChange={(e) => setSelectedRefAssetId(e.target.value)}
                className="max-w-[210px] px-2 py-1 rounded border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                title="Choose an existing image from the Shared Studio & Chat Library"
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
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800"
                >
                  <X className="w-3 h-3" /> Clear
                </button>
              )}
            </div>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={referenceAuthorized}
                onChange={(e) => setReferenceAuthorized(e.target.checked)}
              />
              <span>Authorise reference image for AI transformation</span>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={chatInputRef}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendChat();
                }
              }}
              placeholder="Ask ADRE about a source chain, narrative, or request an image (e.g. 'Create an editorial diagram of...')..."
              className="flex-1 px-3 py-2 text-sm bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
            />
            {speechRecSupported && (
              <button
                type="button"
                onClick={() => handleToggleVoiceInput('chat')}
                className={`inline-flex items-center gap-1 px-3 py-2 text-xs rounded-md border ${
                  listeningTarget === 'chat'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'border-stone-300 dark:border-zinc-700'
                }`}
                title="Voice input"
              >
                {listeningTarget === 'chat' ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" /> Listening...
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" /> Mic
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              disabled={isChatting || !chatInput.trim()}
              onClick={() => void handleSendChat()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {isChatting ? 'Sending...' : 'Send'}
            </button>
          </div>
        </section>
      )}

      {/* 4. STATUS, ALERTS & TRANSLATION GLOSSARY */}
      {subTab === 'status' && state && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                ADRE Honest Capability Matrix
              </div>
              <div className="divide-y divide-stone-200 dark:divide-zinc-800 text-xs">
                {CAPABILITY_MATRIX.map(([cap, st]) => (
                  <div key={cap} className="py-2">
                    <div className="font-medium text-stone-800 dark:text-zinc-200">{cap}</div>
                    <div className="text-stone-500 dark:text-zinc-400">{st}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="p-5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-amber-600" />
                  ADRE Alerts ({state.alerts.length})
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await clearAdreAlertsApi();
                      setState(res.state);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-stone-300 dark:border-zinc-700 rounded"
                  >
                    <Trash2 className="w-3 h-3" /> Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadJson(state, 'adre_workspace_backup.json')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-stone-300 dark:border-zinc-700 rounded"
                  >
                    <Download className="w-3 h-3" /> Export Backup
                  </button>
                </div>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                {state.alerts.length === 0 ? (
                  <p className="text-stone-500">No active alerts.</p>
                ) : (
                  state.alerts.slice(0, 20).map((al) => (
                    <div key={al.id} className="p-2.5 border border-stone-200 dark:border-zinc-800 rounded">
                      <div className="flex justify-between text-[11px] font-semibold">
                        <span className="uppercase">{al.kind}</span>
                        <span className="font-mono-tabular text-stone-500">{al.at.slice(0, 19)}</span>
                      </div>
                      <div className="text-stone-700 dark:text-zinc-300 mt-0.5">{al.text}</div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Bilingual Glossary + Ask-a-Speaker 3-Sentence Card */}
          <section className="p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 rounded-lg space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Languages className="w-4 h-4 text-blue-600" />
                  Bilingual Translation Glossary &amp; Ask-a-Speaker Card
                </h3>
                <p className="text-xs text-stone-500 dark:text-zinc-400">
                  Original-language passages remain immutable. Track register/slang tags and export a 3-sentence "Ask a Speaker" card for native speaker review.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleExportSpeakerCard}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                >
                  <Download className="w-3 h-3" /> Export Ask-a-Speaker (3 Sentences)
                </button>
                <input
                  ref={speakerCardInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportSpeakerCard(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => speakerCardInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-zinc-700 rounded hover:bg-stone-50 dark:hover:bg-zinc-800"
                >
                  <Upload className="w-3 h-3" /> Import Speaker Card JSON
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <select
                value={glLang}
                onChange={(e) => setGlLang(e.target.value)}
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {ADRE_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <input
                value={glOrig}
                onChange={(e) => setGlOrig(e.target.value)}
                placeholder="Original source phrase *"
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <input
                value={glTr}
                onChange={(e) => setGlTr(e.target.value)}
                placeholder="Translation *"
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <select
                value={glRegisterTag}
                onChange={(e) => setGlRegisterTag(e.target.value as (typeof REGISTER_TAGS)[number])}
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                {REGISTER_TAGS.map((rt) => (
                  <option key={rt} value={rt}>
                    Register: {rt}
                  </option>
                ))}
              </select>
              <input
                value={glToneLabel}
                onChange={(e) => setGlToneLabel(e.target.value)}
                placeholder="Tone label (optional)"
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              />
              <select
                value={glConf}
                onChange={(e) => setGlConf(e.target.value as 'low' | 'medium' | 'high')}
                className="px-3 py-2 bg-stone-50 dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-md"
              >
                <option value="low">Confidence: Low</option>
                <option value="medium">Confidence: Medium</option>
                <option value="high">Confidence: High</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={glVerified}
                  onChange={(e) => setGlVerified(e.target.checked)}
                />
                <span>Verified by a competent speaker</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isTranslating || !glOrig.trim()}
                  onClick={async () => {
                    setIsTranslating(true);
                    setErrorMsg(null);
                    try {
                      const res = await adreGlossaryActionApi({
                        action: 'translate_assist',
                        orig: glOrig.trim(),
                        targetLang: glLang,
                      });
                      setState(res.state);
                      setGlOrig('');
                      setGlTr('');
                    } catch (err: any) {
                      setErrorMsg(err?.message || 'AI draft translation failed.');
                    } finally {
                      setIsTranslating(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-stone-300 dark:border-zinc-700 rounded-md hover:bg-stone-50 dark:hover:bg-zinc-800 disabled:opacity-40"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  {isTranslating ? 'Drafting...' : 'AI Draft Translation (Unverified)'}
                </button>
                <button
                  type="button"
                  disabled={!glOrig.trim() || !glTr.trim()}
                  onClick={async () => {
                    const res = await adreGlossaryActionApi({
                      action: 'add',
                      lang: glLang,
                      orig: glOrig.trim(),
                      tr: glTr.trim(),
                      conf: glConf,
                      registerTag: glRegisterTag,
                      toneLabel: glToneLabel.trim() || undefined,
                      verified: glVerified,
                    });
                    setState(res.state);
                    setGlOrig('');
                    setGlTr('');
                    setGlToneLabel('');
                    setGlVerified(false);
                  }}
                  className="px-4 py-1.5 font-semibold bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-40"
                >
                  Add Glossary Entry
                </button>
              </div>
            </div>

            {state.glossary.length > 0 && (
              <div className="divide-y divide-stone-200 dark:divide-zinc-800 text-xs pt-2">
                {state.glossary.map((g) => (
                  <div
                    key={g.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div>
                        <span className="font-semibold text-stone-900 dark:text-zinc-100">{g.lang}:</span>{' '}
                        <span className="font-medium text-stone-800 dark:text-zinc-200">{g.orig}</span>{' '}
                        <span aria-hidden="true">→</span>{' '}
                        <span className="text-blue-700 dark:text-blue-400 font-medium">{g.tr}</span>
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono-tabular">
                        Confidence: {g.conf} · Register: {g.registerTag || 'Not sure'}
                        {g.toneLabel ? ` · Tone: ${g.toneLabel}` : ''} ·{' '}
                        {g.verified ? 'Speaker-Verified' : 'UNVERIFIED'}
                        {g.translatedBy ? ` · ${g.translatedBy}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adreGlossaryActionApi({ action: 'toggle_verify', id: g.id });
                        setState(res.state);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] shrink-0 ${
                        g.verified
                          ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                          : 'border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {g.verified ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <AlertTriangle className="w-3 h-3" />
                      )}
                      {g.verified ? 'Verified' : 'Verify Translation'}
                    </button>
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
