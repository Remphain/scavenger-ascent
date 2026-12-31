import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Cloud,
  CloudUpload,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { stripSecretsDeep } from '../lib/libraryStore.ts';
import type { InvestigationCase } from '../types/investigation.ts';

interface CloudInvestigationSummary {
  id: number;
  caseKey: string;
  title: string;
  question: string;
  status: string;
  payloadJson: string;
  updatedAt: string;
}

interface CloudSyncCardProps {
  runtimeMode: 'server' | 'standalone';
  activeCase?: InvestigationCase | null;
  allCases?: InvestigationCase[];
  onImportBackup?: (jsonData: unknown) => void;
}

export const CloudSyncCard: React.FC<CloudSyncCardProps> = ({
  runtimeMode,
  activeCase,
  allCases = [],
  onImportBackup,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<CloudInvestigationSummary[]>([]);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const loadCloudCases = useCallback(async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/cloud/investigations');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Could not load saved cloud investigations.');
      }
      setItems(Array.isArray(data?.investigations) ? data.investigations : []);
    } catch (err: unknown) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not load cloud investigations.',
      });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (nextUser && runtimeMode === 'server') {
        void (async () => {
          try {
            await authFetch('/api/auth/me');
            await loadCloudCases();
          } catch (err: unknown) {
            setMsg({
              kind: 'err',
              text: err instanceof Error ? err.message : 'Could not verify your signed-in session.',
            });
          }
        })();
      } else {
        setItems([]);
      }
    });
    return () => unsub();
  }, [loadCloudCases, runtimeMode]);

  const handleSignIn = async () => {
    setMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Sign-in was cancelled or blocked by the browser.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setMsg(null);
    setConfirmDeleteKey(null);
    try {
      await logOut();
      setItems([]);
      setMsg({ kind: 'ok', text: 'Signed out.' });
    } catch (err: unknown) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not sign out.',
      });
    }
  };

  const saveCasesToCloud = async (targets: InvestigationCase[]) => {
    if (!targets.length) {
      setMsg({ kind: 'err', text: 'No investigation is open to save yet.' });
      return;
    }
    setMsg(null);
    setBusy(true);
    let savedCount = 0;
    try {
      for (const item of targets) {
        const sanitized = stripSecretsDeep(item);
        const res = await authFetch(
          `/api/cloud/investigations/${encodeURIComponent(item.id)}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              title: item.title || 'Untitled Investigation',
              question: item.question || '',
              status: item.status || 'active',
              payload: sanitized,
            }),
          },
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || `Could not save "${item.title || item.id}".`);
        }
        savedCount++;
      }
      await loadCloudCases();
      setMsg({
        kind: 'ok',
        text:
          savedCount === 1
            ? `Saved "${targets[0].title || 'Untitled Investigation'}" to your account.`
            : `Saved ${savedCount} investigations to your account.`,
      });
    } catch (err: unknown) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to save to your account.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenCloudCase = (row: CloudInvestigationSummary) => {
    setMsg(null);
    try {
      const parsed = JSON.parse(row.payloadJson);
      onImportBackup?.({ cases: [parsed], activeCaseId: parsed?.id || row.caseKey });
      setMsg({ kind: 'ok', text: `Opened "${row.title}" in your workspace.` });
    } catch {
      setMsg({ kind: 'err', text: 'That saved copy could not be read.' });
    }
  };

  const handleDeleteCloudCase = async (caseKey: string, title: string) => {
    setMsg(null);
    setBusy(true);
    try {
      const res = await authFetch(
        `/api/cloud/investigations/${encodeURIComponent(caseKey)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Could not remove saved investigation.');
      }
      setConfirmDeleteKey(null);
      setItems((prev) => prev.filter((item) => item.caseKey !== caseKey));
      setMsg({ kind: 'ok', text: `Removed "${title}" from your account.` });
    } catch (err: unknown) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not remove saved investigation.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (runtimeMode !== 'server') {
    return (
      <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <Cloud className="w-4 h-4 text-[#2962FF] shrink-0" />
          Account &amp; Cloud Sync
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Cloud sign-in and cross-device sync require the hosted web app connection. Your local work on this device stays available offline.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#2962FF] shrink-0" />
            Account &amp; Cloud Sync
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {authLoading
              ? 'Checking sign-in state...'
              : user
                ? `Signed in as ${user.displayName || user.email || 'Account'}. API keys are stripped before saving.`
                : 'Sign in with Google to save investigations to your account and open them on another device. API keys are never uploaded.'}
          </p>
        </div>

        {!authLoading &&
          (user ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={busy}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#2A2E39] bg-slate-50 dark:bg-[#131722] text-slate-800 dark:text-slate-200 hover:border-rose-400 disabled:opacity-50 shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={busy}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] disabled:opacity-50 shrink-0"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>
          ))}
      </div>

      {msg && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            msg.kind === 'ok'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
              : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      {user && (
        <div className="space-y-3 pt-1 border-t border-slate-200 dark:border-[#2A2E39]">
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              disabled={busy || !activeCase}
              onClick={() => activeCase && void saveCasesToCloud([activeCase])}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#2962FF] text-white hover:bg-[#1E53E5] disabled:opacity-50"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              Save current case
            </button>
            {allCases.length > 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveCasesToCloud(allCases)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-slate-800 dark:text-slate-200 hover:border-[#2962FF] disabled:opacity-50"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                Save all ({allCases.length})
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void loadCloudCases()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-slate-700 dark:text-slate-200 hover:border-[#2962FF] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {items.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No investigations saved to your account yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#2A2E39] border border-slate-200 dark:border-[#2A2E39] rounded-lg overflow-hidden">
              {items.map((row) => (
                <li
                  key={row.caseKey}
                  className="p-3 bg-slate-50/70 dark:bg-[#131722] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {row.title}
                    </div>
                    {row.question && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {row.question}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Updated {new Date(row.updatedAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenCloudCase(row)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#1E222D] border border-slate-300 dark:border-[#2A2E39] text-slate-800 dark:text-slate-200 font-medium hover:border-[#2962FF]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Open
                    </button>
                    {confirmDeleteKey === row.caseKey ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteCloudCase(row.caseKey, row.title)}
                          className="px-2.5 py-1.5 rounded-md bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1.5 rounded-md border border-slate-300 dark:border-[#2A2E39] text-slate-600 dark:text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Remove ${row.title}`}
                        onClick={() => setConfirmDeleteKey(row.caseKey)}
                        className="p-1.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
