export type AdrePersonality = 'Analyst' | 'Guide' | 'Sentinel' | 'Conversationalist';

export type AdreStudioMode =
  | 'auto'
  | 'balanced'
  | 'witty'
  | 'reflective'
  | 'direct'
  | 'curious'
  | 'screenplay-aware';

export type AdreDocStatus =
  | 'queued'
  | 'extracting'
  | 'safety_check'
  | 'structuring'
  | 'analysing'
  | 'profiling'
  | 'ready'
  | 'failed'
  | 'ocr_needed'
  | 'waiting';

export type AdreSafetyVerdict = 'safety_ok' | 'waiting' | 'emergency' | 'personal';

export interface AdreSafetyAssessment {
  verdict: AdreSafetyVerdict;
  allowed: boolean;
  reason: string;
  matchedRule: string;
  gateMode: 'pattern-v1';
  protectionContextDetected?: boolean;
}

export interface AdreStudioDocument {
  id: string;
  name: string;
  format: string;
  sizeBytes: number;
  ingestedAt: string;
  status: AdreDocStatus;
  progressLabel: string;
  pageCount: number;
  charCount: number;
  extractedText: string;
  safetyStatus: 'safety_ok' | 'waiting' | 'unscanned';
  safetyReason?: string;
  errorMsg?: string;
  hasInMemorySource?: boolean;
}

export interface AdreAiDeepLanguageNotes {
  analyzedAt: string;
  providerLabel: string;
  styleVoiceSummary: string;
  references: Array<{ ref: string; meaningInContext: string }>;
  idiomsAndSlang: Array<{ expr: string; nuance: string }>;
  responseGuidelines: string[];
}

export interface AdreNarrativeProfile {
  docId: string;
  sourceName: string;
  sourceFormat: string;
  pageCount: number;
  ingestedAt: string;
  builtAt: string;
  wordCount: number;
  sentenceCount: number;
  sceneHeadings: string[];
  speakers: Array<{ name: string; turns: number }>;
  questionCount: number;
  exclamationCount: number;
  dialogueTurnCount: number;
  avgTurnWords?: number;
  registerClassification: 'formal' | 'mixed' | 'informal_conversational' | 'dramatic_screenplay';
  toneSignals: string[];
  informalOrEvolvingTerms: string[];
  topThemes: string[];
  recurringPhrases?: Array<{ phrase: string; count: number }>;
  namedReferences?: Array<{ term: string; count: number; sampleLine: string }>;
  distinctiveVocabulary?: Array<{ word: string; count: number }>;
  dialogueCadenceSamples?: Array<{ speaker?: string; line: string }>;
  aiDeepNotes?: AdreAiDeepLanguageNotes;
  observations: Array<{
    kind: 'observation' | 'uncertainty';
    text: string;
    sourceRef: string;
  }>;
}

export interface AdreCrossSourceProfile {
  sourceCount: number;
  sourceNames: string[];
  builtAt: string;
  sharedThemes: Array<{ theme: string; docCount: number; sources: string[] }>;
  sharedToneSignals: Array<{ signal: string; docCount: number; sources: string[] }>;
  sharedSpeakers: Array<{ speaker: string; docCount: number; totalTurns: number; sources: string[] }>;
  combinedPhrases?: Array<{ phrase: string; docCount: number; totalCount: number; sources: string[] }>;
  combinedReferences?: Array<{ term: string; docCount: number; sources: string[]; sampleLine: string }>;
  combinedVocabulary?: Array<{ word: string; docCount: number; totalCount: number; sources: string[] }>;
  combinedDialogueSamples?: Array<{ sourceName: string; speaker?: string; line: string }>;
  totalScenesAcrossSources: number;
  totalDialogueTurnsAcrossSources: number;
  registerBreakdown: Record<string, number>;
}

export interface AdreLearningHistoryEntry {
  id: string;
  at: string;
  level: 'info' | 'warning' | 'error';
  action:
    | 'ingest'
    | 'extract'
    | 'safety_block'
    | 'safety_ok'
    | 'profile_build'
    | 'ai_deep_learn'
    | 'reprocess'
    | 'remove'
    | 'reset'
    | 'error'
    | 'export';
  detail: string;
  docName?: string;
}

export interface AdreLearnedExpression {
  id: string;
  expr: string;
  note: string;
  source: string;
  at: string;
}

export interface AdreWorkspaceClientState {
  v: 1;
  prefs: {
    personality: AdrePersonality;
    studioMode?: AdreStudioMode;
    adaptationIntensity?: number; // 0-100, default 65
    styleManuallyOverridden?: boolean;
    contextMigrationApplied?: boolean;
    replyRuleVersion?: 'v1' | 'off';
    busyChatEnabled?: boolean;
    learnFromScripts?: boolean;
    learnFromConversations?: boolean;
    respondInKind?: boolean;
    sendDocs: boolean;
    tutorLevel: string;
    tutorDiscipline: string;
    lastTopic: string;
    lastAdapters: string[];
    scheduleMinutes: number;
  };
  convos: Array<{
    id: string;
    title: string;
    msgs: Array<{
      id: string;
      role: 'user' | 'assistant';
      text: string;
      provider?: string;
      safetyKind?: 'emergency' | 'personal' | 'harm_gate';
      matchedRefs?: string[];
      selectedScripts?: string[];
      crossReferences?: string[];
      inferredStyle?: string;
      learnedFromConvo?: string[];
      imageAttachment?: import('./media.ts').ChatImageAttachment;
      imageIntent?: import('./media.ts').ImageIntentKind;
      imageUnavailableReason?: string;
      referenceAssetId?: string;
      at: string;
    }>;
  }>;
  activeConvoId: string;
  tutorMsgs: Array<{
    id: string;
    role: 'user' | 'assistant';
    text: string;
    provider?: string;
    safetyKind?: 'emergency' | 'personal' | 'harm_gate';
    restatedPrompt?: string;
    matchedRefs?: string[];
    selectedScripts?: string[];
    crossReferences?: string[];
    inferredStyle?: string;
    at: string;
  }>;
  learnedExpressions?: AdreLearnedExpression[];
  sources: Array<{
    id: string;
    origin: string;
    topic: string;
    title: string;
    url: string;
    date: string;
    access: string;
    cls: string;
    status: 'lead: unverified';
    zone: string;
    jurisdiction: string;
    retrieval: 'metadata only';
    jobId: string;
    retrievedAt: string;
  }>;
  jobs: Array<{
    id: string;
    topic: string;
    adapters: string[];
    status: 'done' | 'failed';
    startedAt: string;
    finishedAt: string;
    found: number;
    added: number;
    errors: string[];
  }>;
  glossary: Array<{
    id: string;
    lang: string;
    orig: string;
    tr: string;
    conf: 'low' | 'medium' | 'high';
    registerTag?: 'Standard' | 'Informal' | 'Slang or local' | 'New or changing' | 'Not sure';
    toneLabel?: string;
    verified: boolean;
    at: string;
    translatedBy?: string;
  }>;
  alerts: Array<{ id: string; at: string; kind: string; text: string; read: boolean }>;
  audit: Array<{ at: string; action: string; detail: string }>;
}
