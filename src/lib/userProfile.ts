import type { UserProfile } from '../types/investigation.ts';

const USER_PROFILE_KEY = 'scav_user_profile_v1';

export function loadUserProfile(): UserProfile {
  if (typeof window === 'undefined') {
    return { preferredName: '' };
  }
  try {
    const raw = localStorage.getItem(USER_PROFILE_KEY);
    if (!raw) return { preferredName: '' };
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed ? parsed : { preferredName: '' };
  } catch {
    return { preferredName: '' };
  }
}

export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    const toSave: UserProfile = {
      ...profile,
      registeredAt: profile.registeredAt || new Date().toISOString(),
    };
    localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(toSave));
    window.dispatchEvent(new CustomEvent('scav-user-profile-changed', { detail: toSave }));
  } catch {
    // Ignore quota issues
  }
}
