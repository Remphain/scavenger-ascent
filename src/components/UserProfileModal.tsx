import React, { useState, useEffect } from 'react';
import {
  User,
  Check,
  Copy,
  Download,
  Share2,
  Smartphone,
  ShieldCheck,
  Sparkles,
  X,
  FileCode2,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import type { UserGender, UserHeritage, UserProfile } from '../types/investigation.ts';
import { getAndreInformalGreeting, loadUserProfile, saveUserProfile, calculateYoungerPossibleAge } from '../lib/userProfile.ts';
import { downloadStandaloneApkHtml, getShareableAppUrl } from '../lib/apkHtmlExport.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  onResetToCleanSlate?: () => void;
}

export const UserProfileModal: React.FC<Props> = ({ open, onClose, onResetToCleanSlate }) => {
  const [profile, setProfile] = useState<UserProfile>(loadUserProfile);
  const [firstName, setFirstName] = useState(profile.firstName || profile.preferredName?.split(' ')[0] || '');
  const [lastName, setLastName] = useState(profile.lastName || profile.preferredName?.split(' ').slice(1).join(' ') || '');
  const [birthYear, setBirthYear] = useState<string>(profile.birthYear ? String(profile.birthYear) : '');
  const [roleOrCallsign, setRoleOrCallsign] = useState(profile.roleOrCallsign || '');
  const [agencyOrDesk, setAgencyOrDesk] = useState(profile.agencyOrDesk || '');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isCompilingApk, setIsCompilingApk] = useState(false);
  const [apkDownloadUrl, setApkDownloadUrl] = useState<string | null>(null);
  const [apkError, setApkError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (open) {
      const p = loadUserProfile();
      setProfile(p);
      setFirstName(p.firstName || p.preferredName?.split(' ')[0] || '');
      setLastName(p.lastName || p.preferredName?.split(' ').slice(1).join(' ') || '');
      setBirthYear(p.birthYear ? String(p.birthYear) : '');
      setRoleOrCallsign(p.roleOrCallsign || '');
      setAgencyOrDesk(p.agencyOrDesk || '');
      setSavedSuccess(false);
      setConfirmReset(false);
    }
  }, [open]);

  if (!open) return null;

  const parsedBirthYear = parseInt(birthYear, 10);
  const youngerAge = calculateYoungerPossibleAge(isNaN(parsedBirthYear) ? undefined : parsedBirthYear);

  const previewGreeting = getAndreInformalGreeting({
    firstName,
    lastName,
    birthYear: isNaN(parsedBirthYear) ? undefined : parsedBirthYear,
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: UserProfile = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      birthYear: isNaN(parsedBirthYear) ? undefined : parsedBirthYear,
      roleOrCallsign: roleOrCallsign.trim() || undefined,
      agencyOrDesk: agencyOrDesk.trim() || undefined,
      registeredAt: profile.registeredAt || new Date().toISOString(),
    };
    saveUserProfile(updated);
    setProfile(updated);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1500);
  };

  const shareableUrl = getShareableAppUrl() || (typeof window !== 'undefined' ? window.location.origin : '');

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareableUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // fallback
    }
  };

  const handleDownloadDirectApk = async () => {
    setIsCompilingApk(true);
    setApkError(null);
    try {
      const res = await fetch('/api/apk/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appName: 'SCAVENGER',
          packageName: 'com.scavenger.intelligence',
          versionCode: 103,
          versionName: '11.5.0',
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error || 'This feature needs a server and is not available right now.');
      }
      const data = await res.json();
      if (data.downloadPath) {
        setApkDownloadUrl(data.downloadPath);
        const a = document.createElement('a');
        a.href = data.downloadPath;
        a.download = data.fileName || 'SCAVENGER-Android-Build-Kit.zip';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        throw new Error('Build kit packaging did not return a download link.');
      }
    } catch (err: any) {
      setApkError(err?.message || 'This feature needs a server and is not available right now.');
    } finally {
      setIsCompilingApk(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-[#1E222D] border border-slate-200 dark:border-[#2A2E39] rounded-2xl shadow-2xl max-w-lg w-full p-4 sm:p-6 space-y-4 sm:space-y-6 max-h-[90dvh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#2A2E39] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#2962FF] text-white">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                User Profile &amp; Registration
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Register your name and birth year for child protection safeguards
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2A2E39]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {savedSuccess && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Profile saved! Welcome, <strong>{firstName || 'Investigator'}</strong>.</span>
          </div>
        )}

        {/* Form: Registration */}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                First Name *
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g., Alex"
                className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Last Name *
              </label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g., Nkosi"
                className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Birth Year (e.g. 2012 or 1995) *
            </label>
            <input
              type="number"
              required
              min={1900}
              max={new Date().getFullYear()}
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value)}
              placeholder="YYYY"
              className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
            />
            {youngerAge !== null && (
              <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>Approximate age (younger possible age for safety): <strong>{youngerAge} years old</strong></span>
                {youngerAge < 18 && (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">Child protection safeguards active</span>
                )}
              </div>
            )}
          </div>

          <div className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 text-xs text-blue-900 dark:text-blue-200">
            <span className="font-semibold">Andre&apos;s greeting:</span> &ldquo;{previewGreeting}&rdquo;
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Role / Title (Optional)
              </label>
              <input
                type="text"
                value={roleOrCallsign}
                onChange={(e) => setRoleOrCallsign(e.target.value)}
                placeholder="e.g., Lead Investigator"
                className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Organization / Desk (Optional)
              </label>
              <input
                type="text"
                value={agencyOrDesk}
                onChange={(e) => setAgencyOrDesk(e.target.value)}
                placeholder="e.g., Forensic Audit Desk"
                className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#131722] text-slate-900 dark:text-white focus:outline-none focus:border-[#2962FF]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-50 dark:hover:bg-[#131722]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-[#2962FF] hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Save Name &amp; Profile
            </button>
          </div>
        </form>

        {/* Section: Send Untainted Ready-to-Install Version to Someone Else */}
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/20 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200">
            <Sparkles className="w-4 h-4 text-[#2962FF]" />
            Send Untainted App to Someone Else (They Just Install It)
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Send an untainted copy of this app to a collaborator. Your private investigation dossiers remain completely clean and isolated, while all <strong>API router configurations, models, Deriv 24/7 feeds, and public data connectors stay 100% intact</strong> so they can test immediately without any HTML to APK builder!
          </p>

          <div className="space-y-2 pt-1">
            {/* Option 1: Real Android Capacitor Build Kit */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-3 bg-white dark:bg-[#131722] border border-blue-200 dark:border-blue-800 rounded-lg">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-emerald-600" />
                  Android Build Kit (.zip for Capacitor + Gradle)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Real Android APKs must be compiled with Android SDK/Gradle &amp; your private keystore. Download this kit with the real workflow config, or use the Direct Web App Link below for instant 1-tap install.
                </div>
              </div>
              <button
                type="button"
                disabled={isCompilingApk}
                onClick={handleDownloadDirectApk}
                className="px-3 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {isCompilingApk ? 'Packaging...' : 'Download Build Kit'}
              </button>
            </div>
            {apkError && <div className="text-xs text-red-600 dark:text-red-400">{apkError}</div>}

            {/* Option 2: Shareable App Link for instant 1-tap browser install */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-3 bg-white dark:bg-[#131722] border border-blue-200 dark:border-blue-800 rounded-lg">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ExternalLink className="w-4 h-4 text-[#2962FF]" />
                  Direct Web App Link
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  Opens directly in any browser with instant 1-tap PWA installation.
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-3 py-2 text-xs font-semibold bg-[#2962FF] hover:bg-blue-700 text-white rounded-lg transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 shrink-0"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copied Link' : 'Copy Direct Link'}
              </button>
            </div>

            {/* Option 3: Direct Standalone Single-File HTML */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-3 bg-white dark:bg-[#131722] border border-blue-200 dark:border-blue-800 rounded-lg">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileCode2 className="w-4 h-4 text-indigo-600" />
                  Self-Contained Standalone HTML
                </div>
                <div className="text-[11px] text-slate-500">
                  Runs instantly offline in Chrome/Safari/Edge with zero build steps.
                </div>
              </div>
              <button
                type="button"
                onClick={() => void downloadStandaloneApkHtml('SCAVENGER_Clean_Standalone.html')}
                className="px-3 py-2 text-xs font-semibold border border-indigo-600 text-indigo-600 dark:text-indigo-400 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download HTML
              </button>
            </div>
          </div>
        </div>

        {/* Optional Clean Slate Reset */}
        {onResetToCleanSlate && (
          <div className="pt-2 border-t border-slate-200 dark:border-[#2A2E39] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500">
              {confirmReset
                ? 'Clear active desk? Saved archives remain completely safe.'
                : 'Want to clear your own local workspace?'}
            </span>
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetToCleanSlate();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-rose-600 hover:text-rose-700 dark:text-rose-400 font-semibold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset to Clean Slate
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
