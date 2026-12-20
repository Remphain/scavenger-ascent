export type ImageIntentKind =
  | 'discuss_or_question'
  | 'explain_existing'
  | 'generate_new'
  | 'edit_existing'
  | 'fictional_illustration';

export type GeneratedImageKind =
  | 'illustration'
  | 'diagram'
  | 'artwork'
  | 'report_visual'
  | 'edited_asset';

export type MediaAssetOrigin = 'generated_synthetic' | 'edited_derived' | 'uploaded_reference';

export type ImageSourceContext =
  | 'scavenger_chat'
  | 'adre_chat'
  | 'photo_studio'
  | 'ai_generator';

export interface MediaAsset {
  id: string;
  title: string;
  prompt: string;
  revisedPrompt?: string;
  kind: GeneratedImageKind;
  origin: MediaAssetOrigin;
  isEvidence: false;
  syntheticWarning: string;
  providerId: string;
  providerLabel: string;
  model: string;
  mimeType: string;
  aspectRatio: string;
  width?: number;
  height?: number;
  bytes: number;
  sha256: string;
  url: string;
  sourceContext: ImageSourceContext;
  caseId?: string;
  caseTitle?: string;
  convoId?: string;
  parentAssetId?: string;
  referenceAssetId?: string;
  referenceAuthorized?: boolean;
  savedToStudio: boolean;
  savedToProject: boolean;
  insertedIntoReport: boolean;
  privacyReviewed: boolean;
  privacyNote?: string;
  createdAt: string;
}

export interface ChatImageAttachment {
  assetId: string;
  url: string;
  title: string;
  origin: MediaAssetOrigin;
  kind: GeneratedImageKind;
  prompt: string;
  providerLabel: string;
  model: string;
  mimeType: string;
  sha256: string;
  syntheticWarning: string;
  savedToStudio: boolean;
  savedToProject: boolean;
  insertedIntoReport: boolean;
}

export type ImageAdapterKind =
  | 'openrouter_image'
  | 'huggingface_inference'
  | 'local_sd_webui'
  | 'vector_svg_ai'
  | 'openai_images_compatible';

export interface ImageProviderAdapterConfig {
  id: string;
  label: string;
  kind: ImageAdapterKind;
  model: string;
  tier: 'free' | 'paid';
  enabled: boolean;
  priority: number;
  envVarName: string;
  endpointUrl?: string;
  supportsEdit: boolean;
  supportsReferenceImage: boolean;
}

export interface ImageProviderAdapterStatus extends ImageProviderAdapterConfig {
  keyConfigured: boolean;
  availability: 'ready' | 'missing_key' | 'paid_locked' | 'disabled' | 'error';
  availabilityDetail: string;
  lastError?: string | null;
  lastCheckedAt?: string | null;
}

export interface ImageRouterPolicy {
  mode: 'auto' | 'manual';
  manualAdapterId: string | null;
  allowPaidUsage: boolean;
  paidAuthorizedAdapterIds: string[];
}

export interface ImageServiceSnapshot {
  updatedAt: string;
  policy: ImageRouterPolicy;
  adapters: ImageProviderAdapterStatus[];
  readyAdapterCount: number;
  assetsCount: number;
}

export interface ImageIntentClassification {
  intent: ImageIntentKind;
  shouldGenerate: boolean;
  imageKind: GeneratedImageKind;
  refinedPrompt: string;
  aspectRatio: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  safetyBlocked: boolean;
  safetyReason?: string;
  rationale: string;
}

export interface ReportVisualEntry {
  id: string;
  assetId: string;
  title: string;
  caption: string;
  url: string;
  kind: GeneratedImageKind;
  origin: MediaAssetOrigin;
  providerLabel: string;
  sha256: string;
  syntheticWarning: string;
  insertedAt: string;
  sourceContext: ImageSourceContext;
}
