export type ViewportPreset = 'desktop' | 'tablet' | 'mobile';

export type ThemeMode = 'dark' | 'light';

export type EmbedStatus = {
  state: 'idle' | 'checking' | 'embeddable' | 'blocked' | 'unknown' | 'error';
  reason?: 'ok' | 'x-frame-options' | 'csp-frame-ancestors' | 'unreachable' | 'invalid-url' | 'rate-limited';
  headerDetail?: string | null;
  status?: number | null;
  responseTimeMs?: number | null;
  finalUrl?: string;
  message?: string;
};

export interface BrowserTab {
  id: string;
  url: string;
  title: string;
  history: string[];
  historyIndex: number;
  reloadKey: number;
  forceEmbed: boolean;
  embedStatus: EmbedStatus;
  iframeLoaded: boolean;
  lastVisitedAt: number;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  pinned?: boolean;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  visitedAt: number;
}

export interface ShieldSettings {
  enabled: boolean;
  blockPopups: boolean;
  stripTrackers: boolean;
  blockKnownDomains: boolean;
  blockScripts: boolean;
  customBlockedDomains: string[];
}

export interface ShieldEvent {
  id: string;
  domain: string;
  kind: 'domain' | 'param';
  detail: string;
  at: number;
}

export interface ShieldStats {
  strippedParamsCount: number;
  blockedNavigationsCount: number;
  recentEvents: ShieldEvent[];
}
