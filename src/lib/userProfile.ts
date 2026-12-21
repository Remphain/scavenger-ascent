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
    // Ignore quota / sandbox issues
  }
}

export function getAndreInformalGreeting(profile: UserProfile): string {
  const name = (profile.preferredName || '').trim();
  const gender = profile.gender;
  const heritage = profile.heritage;

  if (heritage === 'xhosa' && gender === 'female') {
    return name ? `Molo mfazi, ${name}!` : 'Molo mfazi!';
  }
  if (heritage === 'xhosa' && gender === 'male') {
    return name ? `Ekse ${name}!` : 'Exeee!';
  }
  if (heritage === 'coloured' && gender === 'female') {
    return name ? `Hello Meisie, ${name}!` : 'Hello Meisie!';
  }
  if (heritage === 'coloured' && gender === 'male') {
    return name ? `Ahoy Bru, ${name}!` : 'Ahoy Bru!';
  }
  if (heritage === 'white' && gender === 'male') {
    return name ? `Howzit, ${name}!` : 'Howzit!';
  }
  return name ? `Hi ${name}, I'm Andre.` : "Hi, I'm Andre.";
}
