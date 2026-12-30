import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Key,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BYOK_CAPABILITY_MATRIX,
  computeKeyFingerprint,
  getProviderVerificationState,
  loadUserApiKeys,
  saveUserApiKeys,
  verifyUserApiKey,
  type AiProviderId,
  type UserApiKeyStorage,
} from '../lib/userAiClient.ts';

export { loadUserApiKeys, saveUserApiKeys, type UserApiKeyStorage } from '../lib/userAiClient.ts';

const FIRST_LAUNCH_ACK_KEY = 'scav_first_launch_acknowledged_v1';

export function hasAcknowledgedFirstLaunch(): boolean {
  try {
    return localStorage.getItem(FIRST_LAUNCH_ACK_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAcknowledgedFirstLaunch(ack: boolean): void {
  try {
    localStorage.setItem(FIRST_LAUNCH_ACK_KEY, ack ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

interface FirstUseWelcomeModalProps {
  open: boolean;
  onStart: () => void;
}

export const FirstUseWelcomeModal: React.FC<FirstUseWelcomeModalProps> = ({ open, onStart }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="inline-flex p-3 rounded-2xl bg-[#2962FF]/10 text-[#2962FF] dark:text-[#60A5FA] mb-1">
            <Sparkles className="w-8 h-8" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Welcome to SCAVENGER
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            A clean, empty release workspace for structured investigation, evidence grading, and source verification. No sample cases, test history, or saved keys have been loaded.
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Private &amp; Local-First</span>
          </div>
          <p>
            Your investigations, notes, and optional AI keys stay on this device. Keys are never put in backups, reports, or source code—and app updates never erase your work.
          </p>
        </div>

        <button
          type="button"
          onClick={onStart}
          className="w-full py-3.5 px-6 rounded-xl bg-[#2962FF] text-white font-semibold text-base hover:bg-[#1E53E5] shadow-lg shadow-blue-500/25 transition-all min-h-[48px]"
        >
          Start
        </button>
      </div>
    </div>
  );
};

interface ConnectAiModalProps {
  open: boolean;
  onClose: () => void;
  onSavedKeys: () => void;
}

export const ConnectAiModal: React.FC<ConnectAiModalProps> = ({ open, onClose, onSavedKeys }) => {
  const [keys, setKeys] = useState<UserApiKeyStorage>(() => loadUserApiKeys());
  const [showGemini, setShowGemini] = useState(false);
  const [showOpenRouter, setShowOpenRouter] = useState(false);
  const [testStatus, setTestStatus] = useState<{ provider: AiProviderId; ok: boolean; msg: string } | null>(null);
  const [testingProvider, setTestingProvider] = useState<AiProviderId | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setKeys(loadUserApiKeys());
      setTestStatus(null);
      setPasteError(null);
      setSavedMsg(false);
    }
  }, [open]);

  if (!open) return null;

  const geminiState = getProviderVerificationState(keys, 'gemini');
  const openrouterState = getProviderVerificationState(keys, 'openrouter');

  const updateKeyValue = (provider: AiProviderId, value: string) => {
    setTestStatus(null);
    setPasteError(null);
    setKeys((prev) => {
      if (provider === 'gemini') {
        const same = computeKeyFingerprint(value) === prev.geminiVerifiedFingerprint;
        return {
          ...prev,
          geminiKey: value,
          geminiVerifiedFingerprint: same ? prev.geminiVerifiedFingerprint : undefined,
          geminiVerifiedAt: same ? prev.geminiVerifiedAt : undefined,
          geminiVerifiedModel: same ? prev.geminiVerifiedModel : undefined,
        };
      }
      const same = computeKeyFingerprint(value) === prev.openrouterVerifiedFingerprint;
      return {
        ...prev,
        openrouterKey: value,
        openrouterVerifiedFingerprint: same ? prev.openrouterVerifiedFingerprint : undefined,
        openrouterVerifiedAt: same ? prev.openrouterVerifiedAt : undefined,
        openrouterVerifiedModel: same ? prev.openrouterVerifiedModel : undefined,
      };
    });
  };

  const handleTestKey = async (provider: AiProviderId) => {
    const k = provider === 'gemini' ? keys.geminiKey : keys.openrouterKey;
    setTestingProvider(provider);
    setTestStatus(null);
    const result = await verifyUserApiKey(provider, k);
    setTestStatus({ provider, ok: result.ok, msg: result.msg });

    setKeys((prev) => {
      const next: UserApiKeyStorage =
        provider === 'gemini'
          ? {
              ...prev,
              geminiVerifiedFingerprint: result.ok ? result.fingerprint : undefined,
              geminiVerifiedAt: result.ok ? result.verifiedAt : undefined,
              geminiVerifiedModel: result.ok ? result.model : undefined,
            }
          : {
              ...prev,
              openrouterVerifiedFingerprint: result.ok ? result.fingerprint : undefined,
              openrouterVerifiedAt: result.ok ? result.verifiedAt : undefined,
              openrouterVerifiedModel: result.ok ? result.model : undefined,
            };
      // Persist verified test result immediately so status reflects reality.
      return saveUserApiKeys(next);
    });
    onSavedKeys();
    setTestingProvider(null);
  };

  const handleSave = () => {
    saveUserApiKeys(keys);
    setSavedMsg(true);
    setTimeout(() => {
      setSavedMsg(false);
      onSavedKeys();
      onClose();
    }, 600);
  };

  const handleDelete = (provider: AiProviderId) => {
    const updated = saveUserApiKeys(
      provider === 'gemini'
        ? {
            ...keys,
            geminiKey: '',
            geminiVerifiedFingerprint: undefined,
            geminiVerifiedAt: undefined,
            geminiVerifiedModel: undefined,
          }
        : {
            ...keys,
            openrouterKey: '',
            openrouterVerifiedFingerprint: undefined,
            openrouterVerifiedAt: undefined,
            openrouterVerifiedModel: undefined,
          }
    );
    setKeys(updated);
    setTestStatus(null);
    onSavedKeys();
  };

  const handlePaste = async (provider: AiProviderId) => {
    setPasteError(null);
    try {
      const text = await navigator.clipboard.readText();
      if (text?.trim()) {
        updateKeyValue(provider, text.trim());
      } else {
        setPasteError('Clipboard is empty.');
      }
    } catch {
      setPasteError('Clipboard access blocked by browser — tap the box and paste manually.');
    }
  };

  const renderBadge = (state: 'empty' | 'unverified' | 'verified') => {
    if (state === 'verified') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold">
          <CheckCircle2 className="w-3 h-3" />
          Verified
        </span>
      );
    }
    if (state === 'unverified') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
          <AlertTriangle className="w-3 h-3" />
          Not tested yet
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-medium">
        Not set
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-2xl shadow-2xl p-5 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Key className="w-5 h-5 text-[#2962FF]" />
              Connect AI
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Keys stay only on this device and go directly to Gemini or OpenRouter. A key is never marked verified until a real test passes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {savedMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 font-medium">
            Saved on this device.
          </div>
        )}

        {pasteError && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
            {pasteError}
          </div>
        )}

        <div className="space-y-4 text-xs">
          {/* Gemini */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">Google Gemini</span>
                {renderBadge(geminiState.state)}
              </div>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#2962FF] dark:text-[#60A5FA] hover:underline font-medium"
              >
                <span>Get key</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative flex items-center">
              <input
                type={showGemini ? 'text' : 'password'}
                value={keys.geminiKey}
                onChange={(e) => updateKeyValue('gemini', e.target.value)}
                placeholder="AIza..."
                className="w-full px-3 py-2.5 pr-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white font-mono"
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handlePaste('gemini')}
                  className="px-2 py-1 text-[11px] font-medium rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300"
                >
                  Paste
                </button>
                <button
                  type="button"
                  onClick={() => setShowGemini(!showGemini)}
                  aria-label={showGemini ? 'Hide Gemini key' : 'Show Gemini key'}
                  className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  {showGemini ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={testingProvider !== null || !keys.geminiKey.trim()}
                onClick={() => void handleTestKey('gemini')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 font-medium hover:border-[#2962FF] disabled:opacity-50"
              >
                {testingProvider === 'gemini' ? 'Testing...' : 'Test Gemini Key'}
              </button>
              {keys.geminiKey && (
                <button
                  type="button"
                  onClick={() => handleDelete('gemini')}
                  className="text-rose-600 dark:text-rose-400 font-medium hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
              )}
            </div>
            {geminiState.state === 'verified' && geminiState.model && (
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                Active model: {geminiState.model}
              </div>
            )}
          </div>

          {/* OpenRouter */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">OpenRouter</span>
                {renderBadge(openrouterState.state)}
              </div>
              <a
                href="https://openrouter.ai/keys"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#2962FF] dark:text-[#60A5FA] hover:underline font-medium"
              >
                <span>Get key</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative flex items-center">
              <input
                type={showOpenRouter ? 'text' : 'password'}
                value={keys.openrouterKey}
                onChange={(e) => updateKeyValue('openrouter', e.target.value)}
                placeholder="sk-or-v1-..."
                className="w-full px-3 py-2.5 pr-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E222D] text-slate-900 dark:text-white font-mono"
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handlePaste('openrouter')}
                  className="px-2 py-1 text-[11px] font-medium rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300"
                >
                  Paste
                </button>
                <button
                  type="button"
                  onClick={() => setShowOpenRouter(!showOpenRouter)}
                  aria-label={showOpenRouter ? 'Hide OpenRouter key' : 'Show OpenRouter key'}
                  className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  {showOpenRouter ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={testingProvider !== null || !keys.openrouterKey.trim()}
                onClick={() => void handleTestKey('openrouter')}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E222D] text-slate-800 dark:text-slate-200 font-medium hover:border-[#2962FF] disabled:opacity-50"
              >
                {testingProvider === 'openrouter' ? 'Testing...' : 'Test OpenRouter Key'}
              </button>
              {keys.openrouterKey && (
                <button
                  type="button"
                  onClick={() => handleDelete('openrouter')}
                  className="text-rose-600 dark:text-rose-400 font-medium hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>

          {testStatus && (
            <div
              className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                testStatus.ok
                  ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                  : 'border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
              }`}
            >
              {testStatus.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : (
                <Shield className="w-4 h-4 shrink-0 text-rose-600" />
              )}
              <span>{testStatus.msg}</span>
            </div>
          )}

          {/* Honest capability breakdown */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2A2E39] bg-slate-50/70 dark:bg-[#131722] space-y-2">
            <div className="font-semibold text-slate-900 dark:text-white text-[11px]">
              What works directly with your phone&apos;s key
            </div>
            <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              {BYOK_CAPABILITY_MATRIX.map((row) => (
                <li key={row.feature} className="flex items-start gap-2">
                  <span
                    className={`mt-0.5 font-bold shrink-0 ${
                      row.worksWithDeviceKey ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {row.worksWithDeviceKey ? '✓' : '—'}
                  </span>
                  <span>
                    <strong className="text-slate-800 dark:text-slate-100">{row.feature}:</strong> {row.note}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-[#2A2E39]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#1E222D] text-slate-700 dark:text-slate-200 text-xs font-medium hover:border-[#2962FF] min-h-[40px]"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-[#2962FF] text-white text-xs font-semibold hover:bg-[#1E53E5] min-h-[40px]"
          >
            Save &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
};
