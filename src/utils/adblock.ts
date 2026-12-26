import type { ShieldSettings } from '../types';

export const DEFAULT_SHIELD_SETTINGS: ShieldSettings = {
  enabled: true,
  blockPopups: true,
  stripTrackers: true,
  blockKnownDomains: true,
  blockScripts: false,
  customBlockedDomains: [],
};

/**
 * Known advertising, pop-under, and cross-site tracking domains blocked during navigation.
 */
export const KNOWN_AD_TRACKER_DOMAINS: readonly string[] = [
  // Google & programmatic ad tech
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'googletagmanager.com',
  'google-analytics.com',
  'pagead2.googlesyndication.com',
  'adnxs.com',
  'criteo.com',
  'criteo.net',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'casalemedia.com',
  'smartadserver.com',
  'adsrvr.org',
  'moatads.com',
  'amazon-adsystem.com',
  'advertising.com',
  'adroll.com',
  'media.net',
  // Pop-under / streaming ad networks
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'propellerclick.com',
  'exoclick.com',
  'syndication.exoclick.com',
  'trafficjunky.net',
  'juicyads.com',
  'adsterra.com',
  'highperformanceformat.com',
  'effectivegatecpm.com',
  'clickadu.com',
  'hilltopads.com',
  'monetag.com',
  'pushground.com',
  'onclickalgo.com',
  'onclkds.com',
  'tsyndicate.com',
  'realsrv.com',
  'a-ads.com',
  'adf.ly',
  'ouo.io',
  'shorte.st',
  'linkvertise.com',
  'bc.vc',
  // Content recommendation & native ads
  'taboola.com',
  'outbrain.com',
  'mgid.com',
  'revcontent.com',
  'zergnet.com',
  // Trackers & analytics pixels
  'scorecardresearch.com',
  'quantserve.com',
  'hotjar.com',
  'clarity.ms',
  'mixpanel.com',
  'amplitude.com',
  'segment.io',
  'segment.com',
  'heapanalytics.com',
  'fullstory.com',
  'mouseflow.com',
  'connect.facebook.net',
  'pixel.facebook.com',
  'ads.tiktok.com',
  'analytics.tiktok.com',
  'bat.bing.com',
  'mc.yandex.ru',
  'branch.io',
  'adjust.com',
  'appsflyer.com',
  'adcolony.com',
  'applovin.com',
  'unityads.unity3d.com',
];

export const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_name',
  'utm_reader',
  'utm_viz_id',
  'utm_pubreferrer',
  'fbclid',
  'gclid',
  'gclsrc',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'yclid',
  'ttclid',
  'twclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  '_ga',
  '_gl',
  '_hsenc',
  '_hsmi',
  'hsCtaTracking',
  'mkt_tok',
  'oly_enc_id',
  'oly_anon_id',
  'rb_clickid',
  's_kwcid',
  'vero_id',
  'wickedid',
  'zanpid',
  'spm',
  'ref_src',
  'ref_url',
]);

export function normalizeDomainEntry(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0]
    .replace(/\.$/, '');
  if (!cleaned || !cleaned.includes('.') || /\s/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function stripTrackingParams(rawUrl: string): { cleanUrl: string; removedParams: string[] } {
  try {
    const parsed = new URL(rawUrl);
    const removed: string[] = [];
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (TRACKING_QUERY_PARAMS.has(lower) || lower.startsWith('utm_')) {
        removed.push(key);
        parsed.searchParams.delete(key);
      }
    }
    return {
      cleanUrl: removed.length > 0 ? parsed.toString() : rawUrl,
      removedParams: removed,
    };
  } catch {
    return { cleanUrl: rawUrl, removedParams: [] };
  }
}

export function matchesBlockedDomain(rawUrl: string, customDomains: string[] = []): string | null {
  let hostname = '';
  try {
    hostname = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
  if (!hostname) return null;

  const checkMatch = (rule: string) =>
    hostname === rule || hostname.endsWith(`.${rule}`);

  for (const domain of KNOWN_AD_TRACKER_DOMAINS) {
    if (checkMatch(domain)) return domain;
  }
  for (const custom of customDomains) {
    const normalized = normalizeDomainEntry(custom);
    if (normalized && checkMatch(normalized)) return normalized;
  }
  return null;
}

/**
 * Generates strict iframe sandbox flags according to user shield preferences.
 * Removing allow-popups, allow-popups-to-escape-sandbox, allow-top-navigation,
 * and allow-downloads prevents streaming ad pop-unders, redirects, and forced downloads.
 */
export function buildIframeSandbox(shield: ShieldSettings): string {
  const flags = new Set<string>(['allow-same-origin', 'allow-forms', 'allow-presentation']);

  if (!shield.enabled || !shield.blockScripts) {
    flags.add('allow-scripts');
  }

  if (!shield.enabled || !shield.blockPopups) {
    flags.add('allow-popups');
    flags.add('allow-popups-to-escape-sandbox');
    flags.add('allow-downloads');
  }

  return Array.from(flags).join(' ');
}

export function getShieldSignature(shield: ShieldSettings): string {
  return `${shield.enabled ? 1 : 0}${shield.blockPopups ? 1 : 0}${shield.stripTrackers ? 1 : 0}${shield.blockScripts ? 1 : 0}`;
}

/**
 * Strict Permissions-Policy allowlist for the embedded iframe.
 * Denies camera, microphone, geolocation, clipboard, payment, USB, MIDI, and motion sensors.
 */
export const STRICT_IFRAME_ALLOW =
  'autoplay; fullscreen; picture-in-picture; encrypted-media; camera \'none\'; microphone \'none\'; geolocation \'none\'; payment \'none\'; usb \'none\'; midi \'none\'; clipboard-read \'none\'; accelerometer \'none\'; gyroscope \'none\'';
