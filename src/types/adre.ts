export interface AdreWorkspaceClientState {
  v: 1;
  prefs: {
    personality: 'Analyst' | 'Guide' | 'Sentinel' | 'Conversationalist';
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
    msgs: Array<{ id: string; role: 'user' | 'assistant'; text: string; provider?: string; at: string }>;
  }>;
  activeConvoId: string;
  tutorMsgs: Array<{
    id: string;
    role: 'user' | 'assistant';
    text: string;
    provider?: string;
    safetyKind?: 'emergency' | 'personal';
    at: string;
  }>;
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
    verified: boolean;
    at: string;
    translatedBy?: string;
  }>;
  alerts: Array<{ id: string; at: string; kind: string; text: string; read: boolean }>;
  audit: Array<{ at: string; action: string; detail: string }>;
}
