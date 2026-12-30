import type { UserProfile } from '../types/investigation.ts';

const USER_PROFILE_KEY = 'scav_user_profile_v1';

export function loadUserProfile(): UserProfile {
  if (typeof window === 'undefined') {
    return { firstName: '', lastName: '' };
  }
  try {
    const raw = localStorage.getItem(USER_PROFILE_KEY);
    if (!raw) return { firstName: '', lastName: '' };
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed) {
      // Migrate preferredName if present
      if (!parsed.firstName && parsed.preferredName) {
        const parts = parsed.preferredName.trim().split(' ');
        parsed.firstName = parts[0] || '';
        parsed.lastName = parts.slice(1).join(' ') || '';
      }
      return {
        firstName: parsed.firstName || '',
        lastName: parsed.lastName || '',
        birthYear: parsed.birthYear ? Number(parsed.birthYear) : undefined,
        roleOrCallsign: parsed.roleOrCallsign || '',
        agencyOrDesk: parsed.agencyOrDesk || '',
        registeredAt: parsed.registeredAt,
        preferredName: parsed.preferredName,
      };
    }
    return { firstName: '', lastName: '' };
  } catch {
    return { firstName: '', lastName: '' };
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

export function calculateYoungerPossibleAge(birthYear?: number): number | null {
  if (!birthYear || isNaN(birthYear)) return null;
  const currentYear = new Date().getFullYear();
  if (birthYear >= currentYear) return 0;
  const age = currentYear - birthYear - 1;
  return age < 0 ? 0 : age;
}

export function isChildProtected(profile: UserProfile): boolean {
  const age = calculateYoungerPossibleAge(profile.birthYear);
  return age !== null && age < 18;
}

export function getAndreInformalGreeting(profile: UserProfile): string {
  const firstName = (profile.firstName || profile.preferredName || '').trim();
  const age = calculateYoungerPossibleAge(profile.birthYear);

  if (age !== null && age < 13) {
    return firstName ? `Hi ${firstName}! I'm Andre, your friendly learning guide.` : "Hi there! I'm Andre, your friendly learning guide.";
  } else if (age !== null && age < 18) {
    return firstName ? `Hey ${firstName}! Ready for today's mission, investigator?` : "Hey there! Ready for today's mission, investigator.";
  }
  return firstName ? `Hi ${firstName}, I'm Andre.` : "Hi, I'm Andre.";
}

