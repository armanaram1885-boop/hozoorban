import { AppSettings } from '../types';
import { isValidThemeId } from './themes';

const SETTINGS_KEY = 'hozorban_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  reminderEnabled: false,
  reminderMinutesBefore: 15,
  pinEnabled: false,
  biometricEnabled: false,
  theme: 'emerald',
};

export function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      reminderEnabled: Boolean(parsed.reminderEnabled),
      reminderMinutesBefore:
        typeof parsed.reminderMinutesBefore === 'number' &&
        Number.isFinite(parsed.reminderMinutesBefore)
          ? Math.max(5, Math.min(120, Math.round(parsed.reminderMinutesBefore)))
          : 15,
      pinEnabled: Boolean(parsed.pinEnabled && parsed.pinHash && parsed.pinSalt),
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : undefined,
      pinSalt: typeof parsed.pinSalt === 'string' ? parsed.pinSalt : undefined,
      biometricEnabled: Boolean(parsed.biometricEnabled && parsed.biometricCredentialId),
      biometricCredentialId:
        typeof parsed.biometricCredentialId === 'string'
          ? parsed.biometricCredentialId
          : undefined,
      theme: isValidThemeId(parsed.theme) ? parsed.theme : 'emerald',
      activeTerm:
        typeof parsed.activeTerm === 'string' && parsed.activeTerm.trim().length > 0
          ? parsed.activeTerm.trim()
          : undefined,
      promotionDate:
        typeof parsed.promotionDate === 'string' && parsed.promotionDate.trim().length > 0
          ? parsed.promotionDate.trim()
          : undefined,
      professorName:
        typeof parsed.professorName === 'string' && parsed.professorName.trim().length > 0
          ? parsed.professorName.trim()
          : undefined,
      faculty:
        typeof parsed.faculty === 'string' && parsed.faculty.trim().length > 0
          ? parsed.faculty.trim()
          : undefined,
      department:
        typeof parsed.department === 'string' && parsed.department.trim().length > 0
          ? parsed.department.trim()
          : undefined,
      employmentType:
        typeof parsed.employmentType === 'string' && parsed.employmentType.trim().length > 0
          ? parsed.employmentType.trim()
          : undefined,
      academicRank:
        typeof parsed.academicRank === 'string' && parsed.academicRank.trim().length > 0
          ? parsed.academicRank.trim()
          : undefined,
      currentGrade:
        typeof parsed.currentGrade === 'string' && parsed.currentGrade.trim().length > 0
          ? parsed.currentGrade.trim()
          : undefined,
      lastPromotionDate:
        typeof parsed.lastPromotionDate === 'string' && parsed.lastPromotionDate.trim().length > 0
          ? parsed.lastPromotionDate.trim()
          : undefined,
      requestedGrade:
        typeof parsed.requestedGrade === 'string' && parsed.requestedGrade.trim().length > 0
          ? parsed.requestedGrade.trim()
          : undefined,
      universityName:
        typeof parsed.universityName === 'string' && parsed.universityName.trim().length > 0
          ? parsed.universityName.trim()
          : undefined,
      universityLogoDataUrl:
        typeof parsed.universityLogoDataUrl === 'string' &&
        parsed.universityLogoDataUrl.startsWith('data:image/')
          ? parsed.universityLogoDataUrl
          : undefined,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function generateSalt(): string {
  const buf = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
  }
  return bytesToHex(buf);
}

/** Deterministic salted hash using SHA-256 (Web Crypto) with pure-JS fallback for insecure contexts. */
export async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:${pin}:hozorban-v1`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }
  // Fallback multi-round FNV-1a mix for non-HTTPS contexts
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < input.length; i++) {
      const c = input.charCodeAt(i) ^ round;
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ ((c << 3) | round), 0x85ebca6b) >>> 0;
    }
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export async function verifyPin(
  pin: string,
  salt: string | undefined,
  expectedHash: string | undefined,
): Promise<boolean> {
  if (!salt || !expectedHash) return false;
  const computed = await hashPin(pin, salt);
  if (computed.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export async function isBiometricSupported(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !window.PublicKeyCredential ||
    typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !==
      'function'
  ) {
    return false;
  }
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometricCredential(): Promise<string | null> {
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'حضوربان' },
        user: {
          id: userId,
          name: 'hozorban-owner',
          displayName: 'مدرس حضوربان',
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!cred) return null;
    return bytesToBase64(new Uint8Array(cred.rawId));
  } catch {
    return null;
  }
}

export async function verifyBiometricCredential(credentialId: string): Promise<boolean> {
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const rawId = base64ToBytes(credentialId);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            id: rawId.buffer as ArrayBuffer,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return Boolean(assertion);
  } catch {
    return false;
  }
}
