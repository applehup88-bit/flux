export const DEFAULT_HOME_URL = 'https://french-stream.net/';

const ALLOWED_PROTOCOLS = new Set(['https:', 'http:']);

/**
 * Validates and normalizes user-entered URLs or domain names.
 * Rejects unsafe schemes such as javascript:, data:, vbscript:, or file:.
 */
export function normalizeHttpUrl(rawInput: string): { url: string } | { error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { error: 'Veuillez saisir une adresse web.' };
  }

  // Block explicit dangerous schemes before auto-prefixing https://
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    const scheme = trimmed.split(':')[0].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return { error: 'Seuls les liens sécurisés HTTP et HTTPS sont autorisés.' };
    }
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { error: "Cette adresse ne semble pas valide." };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { error: 'Seuls les liens HTTP et HTTPS sont autorisés.' };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    return { error: 'Saisissez un nom de domaine complet (ex. exemple.fr).' };
  }

  if (parsed.username || parsed.password) {
    return { error: 'Les identifiants intégrés dans une URL ne sont pas autorisés.' };
  }

  return { url: parsed.toString() };
}

export function getSafeHref(url: string): string {
  try {
    const parsed = new URL(url);
    if (ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      return parsed.toString();
    }
  } catch {
    // Fallback below
  }
  return DEFAULT_HOME_URL;
}

export function getDomainLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function getDisplayUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.hostname}${path}${parsed.search}`;
  } catch {
    return url;
  }
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "À l'instant";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}
