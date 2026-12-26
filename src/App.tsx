import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Download,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  PanelRight,
  Plus,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Star,
  Sun,
  Tv,
  Unlock,
  WifiOff,
  X,
} from 'lucide-react';
import { AndroidTvModal } from './components/AndroidTvModal';
import { EmbedFallback } from './components/EmbedFallback';
import { PWAInstallModal } from './components/PWAInstallModal';
import { type DrawerSection, SideDrawer } from './components/SideDrawer';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import type {
  BookmarkItem,
  BrowserTab,
  EmbedStatus,
  HistoryEntry,
  ShieldEvent,
  ShieldSettings,
  ShieldStats,
  ThemeMode,
  ViewportPreset,
} from './types';
import {
  buildIframeSandbox,
  DEFAULT_SHIELD_SETTINGS,
  getShieldSignature,
  matchesBlockedDomain,
  STRICT_IFRAME_ALLOW,
  stripTrackingParams,
} from './utils/adblock';
import {
  DEFAULT_HOME_URL,
  getDisplayUrl,
  getDomainLabel,
  getSafeHref,
  normalizeHttpUrl,
} from './utils/url';

const STORAGE_KEYS = {
  bookmarks: 'fluxweb.bookmarks.v1',
  history: 'fluxweb.history.v1',
  theme: 'fluxweb.theme.v1',
  bookmarksBar: 'fluxweb.bookmarksBar.v1',
  viewport: 'fluxweb.viewport.v1',
  autoForce: 'fluxweb.autoForce.v1',
  shield: 'fluxweb.shield.v1',
  shieldStats: 'fluxweb.shieldStats.v1',
} as const;

const EMPTY_SHIELD_STATS: ShieldStats = {
  strippedParamsCount: 0,
  blockedNavigationsCount: 0,
  recentEvents: [],
};

const MAX_TABS = 8;
const MAX_HISTORY = 120;

const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: 'bm-french-stream',
    title: 'French Stream',
    url: DEFAULT_HOME_URL,
    pinned: true,
    createdAt: Date.now(),
  },
];

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function makeTab(url: string, forceEmbed = false): BrowserTab {
  return {
    id: createId('tab'),
    url,
    title: getDomainLabel(url),
    history: [url],
    historyIndex: 0,
    reloadKey: 0,
    forceEmbed,
    embedStatus: { state: 'checking' },
    iframeLoaded: false,
    lastVisitedAt: Date.now(),
  };
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = loadJson<ThemeMode | null>(STORAGE_KEYS.theme, null);
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });
  const [viewportPreset, setViewportPreset] = useState<ViewportPreset>(() => {
    const saved = loadJson<ViewportPreset | null>(STORAGE_KEYS.viewport, null);
    return saved === 'desktop' || saved === 'tablet' || saved === 'mobile' ? saved : 'desktop';
  });
  const [showBookmarksBar, setShowBookmarksBar] = useState<boolean>(() =>
    loadJson<boolean>(STORAGE_KEYS.bookmarksBar, true),
  );
  const [autoForceEmbed, setAutoForceEmbed] = useState<boolean>(() =>
    loadJson<boolean>(STORAGE_KEYS.autoForce, false),
  );

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => {
    const saved = loadJson<BookmarkItem[]>(STORAGE_KEYS.bookmarks, DEFAULT_BOOKMARKS);
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_BOOKMARKS;
  });
  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    const saved = loadJson<HistoryEntry[]>(STORAGE_KEYS.history, []);
    return Array.isArray(saved) ? saved : [];
  });
  const [shield, setShield] = useState<ShieldSettings>(() => {
    const saved = loadJson<Partial<ShieldSettings> | null>(STORAGE_KEYS.shield, null);
    if (!saved || typeof saved !== 'object') return DEFAULT_SHIELD_SETTINGS;
    return {
      ...DEFAULT_SHIELD_SETTINGS,
      ...saved,
      customBlockedDomains: Array.isArray(saved.customBlockedDomains)
        ? saved.customBlockedDomains
        : [],
    };
  });
  const [shieldStats, setShieldStats] = useState<ShieldStats>(() => {
    const saved = loadJson<ShieldStats | null>(STORAGE_KEYS.shieldStats, null);
    if (!saved || typeof saved !== 'object') return EMPTY_SHIELD_STATS;
    return {
      strippedParamsCount: Number(saved.strippedParamsCount) || 0,
      blockedNavigationsCount: Number(saved.blockedNavigationsCount) || 0,
      recentEvents: Array.isArray(saved.recentEvents) ? saved.recentEvents : [],
    };
  });

  const [tabs, setTabs] = useState<BrowserTab[]>(() => [
    makeTab(DEFAULT_HOME_URL, loadJson<boolean>(STORAGE_KEYS.autoForce, false)),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0]?.id ?? '');

  const [addressInput, setAddressInput] = useState<string>(getDisplayUrl(DEFAULT_HOME_URL));
  const [addressError, setAddressError] = useState<string | null>(null);
  const [isAddressFocused, setIsAddressFocused] = useState(false);

  const [cinemaMode, setCinemaMode] = useState(false);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSection, setDrawerSection] = useState<DrawerSection>('bookmarks');
  const [showIOSModal, setShowIOSModal] = useState(false);
  const [showTvModal, setShowTvModal] = useState(false);
  const [dismissedForceBannerForTab, setDismissedForceBannerForTab] = useState<Record<string, boolean>>({});

  const addressRef = useRef<HTMLInputElement>(null);
  const appShellRef = useRef<HTMLDivElement>(null);
  const checkControllersRef = useRef<Map<string, AbortController>>(new Map());

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  );

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0B0D11' : '#F5F6F8');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // Ignore quota errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarks));
    } catch {
      // Ignore quota errors
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      // Ignore quota errors
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.shield, JSON.stringify(shield));
    } catch {
      // Ignore quota errors
    }
  }, [shield]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.shieldStats, JSON.stringify(shieldStats));
    } catch {
      // Ignore quota errors
    }
  }, [shieldStats]);

  const recordShieldEvent = useCallback((event: Omit<ShieldEvent, 'id' | 'at'>, extraCount = 1) => {
    const entry: ShieldEvent = {
      ...event,
      id: createId('sh'),
      at: Date.now(),
    };
    setShieldStats((prev) => ({
      strippedParamsCount:
        event.kind === 'param' ? prev.strippedParamsCount + extraCount : prev.strippedParamsCount,
      blockedNavigationsCount:
        event.kind === 'domain'
          ? prev.blockedNavigationsCount + extraCount
          : prev.blockedNavigationsCount,
      recentEvents: [entry, ...prev.recentEvents].slice(0, 30),
    }));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bookmarksBar, JSON.stringify(showBookmarksBar));
    } catch {
      // Ignore quota errors
    }
  }, [showBookmarksBar]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.viewport, JSON.stringify(viewportPreset));
    } catch {
      // Ignore quota errors
    }
  }, [viewportPreset]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.autoForce, JSON.stringify(autoForceEmbed));
    } catch {
      // Ignore quota errors
    }
  }, [autoForceEmbed]);

  // Keep activeTabId valid when tabs change
  useEffect(() => {
    if (!tabs.some((t) => t.id === activeTabId) && tabs[0]) {
      setActiveTabId(tabs[0].id);
    }
  }, [tabs, activeTabId]);

  // Sync address bar text when active tab or its URL changes
  useEffect(() => {
    if (!isAddressFocused && activeTab) {
      setAddressInput(getDisplayUrl(activeTab.url));
      setAddressError(null);
    }
  }, [activeTab?.id, activeTab?.url, isAddressFocused]);

  // Track Fullscreen API state
  useEffect(() => {
    const onFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const recordHistory = useCallback((url: string) => {
    const entry: HistoryEntry = {
      id: createId('hist'),
      url,
      title: getDomainLabel(url),
      visitedAt: Date.now(),
    };
    setHistory((prev) => {
      const deduped = prev.filter((item, idx) => !(idx === 0 && item.url === url));
      return [entry, ...deduped].slice(0, MAX_HISTORY);
    });
  }, []);

  const checkEmbedForTab = useCallback(async (tabId: string, targetUrl: string) => {
    const existing = checkControllersRef.current.get(tabId);
    if (existing) existing.abort();

    const controller = new AbortController();
    checkControllersRef.current.set(tabId, controller);

    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === tabId
          ? {
              ...tab,
              embedStatus: { state: 'checking' },
            }
          : tab,
      ),
    );

    try {
      const res = await fetch(`/api/check-embed?url=${encodeURIComponent(targetUrl)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      const data = (await res.json()) as {
        embeddable?: boolean | 'unknown';
        reason?: EmbedStatus['reason'];
        headerDetail?: string | null;
        status?: number | null;
        responseTimeMs?: number | null;
        finalUrl?: string;
        message?: string;
      };

      if (controller.signal.aborted) return;

      let nextState: EmbedStatus['state'] = 'unknown';
      if (data.embeddable === true) nextState = 'embeddable';
      else if (data.embeddable === false) nextState = 'blocked';
      else if (data.reason === 'unreachable') nextState = 'unknown';

      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === tabId && tab.url === targetUrl
            ? {
                ...tab,
                embedStatus: {
                  state: nextState,
                  reason: data.reason,
                  headerDetail: data.headerDetail ?? null,
                  status: data.status ?? null,
                  responseTimeMs: data.responseTimeMs ?? null,
                  finalUrl: data.finalUrl,
                  message: data.message,
                },
              }
            : tab,
        ),
      );
    } catch {
      if (controller.signal.aborted) return;
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === tabId && tab.url === targetUrl
            ? {
                ...tab,
                embedStatus: {
                  state: 'unknown',
                  reason: 'unreachable',
                  message: 'Vérification indisponible pour le moment.',
                },
              }
            : tab,
        ),
      );
    } finally {
      if (checkControllersRef.current.get(tabId) === controller) {
        checkControllersRef.current.delete(tabId);
      }
    }
  }, []);

  // Run initial embed check on mount for the default tab
  useEffect(() => {
    const initial = tabs[0];
    if (initial) {
      void checkEmbedForTab(initial.id, initial.url);
      recordHistory(initial.url);
    }
    return () => {
      for (const ctrl of checkControllersRef.current.values()) {
        ctrl.abort();
      }
      checkControllersRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigateTab = useCallback(
    (tabId: string, rawInput: string, pushHistory = true) => {
      const normalized = normalizeHttpUrl(rawInput);
      if ('error' in normalized) {
        setAddressError(normalized.error);
        return;
      }

      let nextUrl = normalized.url;

      if (shield.enabled && shield.blockKnownDomains) {
        const blockedRule = matchesBlockedDomain(nextUrl, shield.customBlockedDomains);
        if (blockedRule) {
          setAddressError(`Domaine publicitaire ou traceur bloqué (${blockedRule}).`);
          recordShieldEvent({
            domain: blockedRule,
            kind: 'domain',
            detail: 'Redirection bloquée par le bouclier anti-pubs',
          });
          return;
        }
      }

      if (shield.enabled && shield.stripTrackers) {
        const stripped = stripTrackingParams(nextUrl);
        if (stripped.removedParams.length > 0) {
          nextUrl = stripped.cleanUrl;
          recordShieldEvent(
            {
              domain: getDomainLabel(nextUrl),
              kind: 'param',
              detail: `${stripped.removedParams.length} traceur(s) retiré(s) : ${stripped.removedParams.slice(0, 3).join(', ')}`,
            },
            stripped.removedParams.length,
          );
        }
      }

      setAddressError(null);
      setIsAddressFocused(false);
      addressRef.current?.blur();
      setDismissedForceBannerForTab((prev) => ({ ...prev, [tabId]: false }));

      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== tabId) return tab;
          const nextHistory = pushHistory
            ? [...tab.history.slice(0, tab.historyIndex + 1), nextUrl]
            : tab.history;
          return {
            ...tab,
            url: nextUrl,
            title: getDomainLabel(nextUrl),
            history: nextHistory,
            historyIndex: pushHistory ? nextHistory.length - 1 : tab.historyIndex,
            reloadKey: tab.reloadKey + 1,
            forceEmbed: autoForceEmbed,
            iframeLoaded: false,
            embedStatus: { state: 'checking' },
            lastVisitedAt: Date.now(),
          };
        }),
      );

      recordHistory(nextUrl);
      void checkEmbedForTab(tabId, nextUrl);
    },
    [autoForceEmbed, checkEmbedForTab, recordHistory, recordShieldEvent, shield],
  );

  const openNewTab = useCallback(
    (targetUrl = DEFAULT_HOME_URL) => {
      if (tabs.length >= MAX_TABS) {
        if (activeTab) {
          navigateTab(activeTab.id, targetUrl);
        }
        return;
      }
      const next = makeTab(targetUrl, autoForceEmbed);
      setTabs((prev) => [...prev, next]);
      setActiveTabId(next.id);
      recordHistory(targetUrl);
      void checkEmbedForTab(next.id, targetUrl);
    },
    [activeTab, autoForceEmbed, checkEmbedForTab, navigateTab, recordHistory, tabs.length],
  );

  const closeTab = useCallback(
    (tabId: string) => {
      const ctrl = checkControllersRef.current.get(tabId);
      if (ctrl) {
        ctrl.abort();
        checkControllersRef.current.delete(tabId);
      }

      setTabs((prev) => {
        if (prev.length === 1) {
          const reset = makeTab(DEFAULT_HOME_URL, autoForceEmbed);
          setActiveTabId(reset.id);
          void checkEmbedForTab(reset.id, reset.url);
          return [reset];
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        const filtered = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const fallback = filtered[Math.max(0, idx - 1)] ?? filtered[0];
          if (fallback) setActiveTabId(fallback.id);
        }
        return filtered;
      });
    },
    [activeTabId, autoForceEmbed, checkEmbedForTab],
  );

  const goBack = useCallback(() => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    const targetIndex = activeTab.historyIndex - 1;
    const targetUrl = activeTab.history[targetIndex];
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTab.id
          ? {
              ...tab,
              url: targetUrl,
              title: getDomainLabel(targetUrl),
              historyIndex: targetIndex,
              reloadKey: tab.reloadKey + 1,
              forceEmbed: autoForceEmbed,
              iframeLoaded: false,
              embedStatus: { state: 'checking' },
            }
          : tab,
      ),
    );
    void checkEmbedForTab(activeTab.id, targetUrl);
  }, [activeTab, autoForceEmbed, checkEmbedForTab]);

  const goForward = useCallback(() => {
    if (!activeTab || activeTab.historyIndex >= activeTab.history.length - 1) return;
    const targetIndex = activeTab.historyIndex + 1;
    const targetUrl = activeTab.history[targetIndex];
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTab.id
          ? {
              ...tab,
              url: targetUrl,
              title: getDomainLabel(targetUrl),
              historyIndex: targetIndex,
              reloadKey: tab.reloadKey + 1,
              forceEmbed: autoForceEmbed,
              iframeLoaded: false,
              embedStatus: { state: 'checking' },
            }
          : tab,
      ),
    );
    void checkEmbedForTab(activeTab.id, targetUrl);
  }, [activeTab, autoForceEmbed, checkEmbedForTab]);

  const reloadActiveTab = useCallback(() => {
    if (!activeTab) return;
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTab.id
          ? {
              ...tab,
              reloadKey: tab.reloadKey + 1,
              iframeLoaded: false,
            }
          : tab,
      ),
    );
    void checkEmbedForTab(activeTab.id, activeTab.url);
  }, [activeTab, checkEmbedForTab]);

  const forceEmbedActiveTab = useCallback(() => {
    if (!activeTab) return;
    setDismissedForceBannerForTab((prev) => ({ ...prev, [activeTab.id]: false }));
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTab.id
          ? {
              ...tab,
              forceEmbed: true,
              iframeLoaded: false,
              reloadKey: tab.reloadKey + 1,
            }
          : tab,
      ),
    );
  }, [activeTab]);

  const toggleFullscreen = useCallback(async () => {
    const el = appShellRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setCinemaMode(false);
      } else {
        await el.requestFullscreen();
        setCinemaMode(true);
      }
    } catch {
      // Fallback smoothly inside iframe sandboxes
      setCinemaMode((prev) => !prev);
    }
  }, []);

  const handleToggleBookmarkCurrent = useCallback(() => {
    if (!activeTab) return;
    const normalizedUrl = activeTab.url;
    setBookmarks((prev) => {
      const exists = prev.find((b) => b.url === normalizedUrl);
      if (exists) {
        return prev.filter((b) => b.id !== exists.id);
      }
      return [
        ...prev,
        {
          id: createId('bm'),
          title: getDomainLabel(normalizedUrl),
          url: normalizedUrl,
          createdAt: Date.now(),
        },
      ];
    });
  }, [activeTab]);

  const handleAddBookmark = useCallback((title: string, url: string) => {
    setBookmarks((prev) => {
      if (prev.some((b) => b.url === url)) return prev;
      return [
        ...prev,
        {
          id: createId('bm'),
          title,
          url,
          createdAt: Date.now(),
        },
      ];
    });
  }, []);

  const handleRemoveBookmark = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const handleInstallPWA = useCallback(() => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSModal(true);
    }
  }, [install, isIOS, isInstallable]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        if (cinemaMode) setCinemaMode(false);
        setTimeout(() => {
          addressRef.current?.focus();
          addressRef.current?.select();
        }, 10);
      } else if (isMod && e.key.toLowerCase() === 't') {
        e.preventDefault();
        openNewTab(DEFAULT_HOME_URL);
      } else if (isMod && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        reloadActiveTab();
      } else if (e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setCinemaMode((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (showIOSModal) setShowIOSModal(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (cinemaMode && !document.fullscreenElement) setCinemaMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cinemaMode, drawerOpen, openNewTab, reloadActiveTab, showIOSModal]);

  const isBookmarked = activeTab ? bookmarks.some((b) => b.url === activeTab.url) : false;
  const isHttps = activeTab ? activeTab.url.startsWith('https://') : true;
  const canGoBack = activeTab ? activeTab.historyIndex > 0 : false;
  const canGoForward = activeTab ? activeTab.historyIndex < activeTab.history.length - 1 : false;

  const isChecking = activeTab?.embedStatus.state === 'checking';
  const showProgressBar =
    activeTab &&
    (isChecking ||
      ((activeTab.forceEmbed || activeTab.embedStatus.state === 'embeddable') &&
        !activeTab.iframeLoaded));

  const viewportWidthClass =
    viewportPreset === 'mobile'
      ? 'mx-auto w-full max-w-[390px] border-x border-neutral-200 dark:border-[#232732] shadow-2xl'
      : viewportPreset === 'tablet'
        ? 'mx-auto w-full max-w-[768px] border-x border-neutral-200 dark:border-[#232732] shadow-2xl'
        : 'w-full';

  return (
    <div
      ref={appShellRef}
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F5F6F8] text-[#111318] dark:bg-[#0B0D11] dark:text-[#F3F4F6]"
    >
      {/* Top Tab & Brand Chrome */}
      {!cinemaMode && (
        <header className="shrink-0 border-b border-neutral-200 bg-white dark:border-[#1E222B] dark:bg-[#101319]">
          <div className="flex h-11 items-center gap-3 px-3 sm:gap-5 sm:px-4">
            {/* Single-line Brand Wordmark */}
            <button
              type="button"
              onClick={() => activeTab && navigateTab(activeTab.id, DEFAULT_HOME_URL)}
              className="shrink-0 whitespace-nowrap text-sm font-bold tracking-tight text-neutral-900 transition-colors hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:text-white dark:hover:text-rose-400"
            >
              FluxWeb
            </button>

            {/* Fluid Tab Strip */}
            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
              {tabs.map((tab) => {
                const isActive = tab.id === activeTab?.id;
                return (
                  <div
                    key={tab.id}
                    className={`group flex h-8 max-w-[200px] min-w-[100px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs transition-colors duration-150 ${
                      isActive
                        ? 'bg-neutral-100 font-medium text-neutral-900 dark:bg-[#1C202A] dark:text-white'
                        : 'text-neutral-500 hover:bg-neutral-100/70 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-[#161A22] dark:hover:text-neutral-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTabId(tab.id)}
                      className="min-w-0 flex-1 truncate text-left"
                    >
                      {tab.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => closeTab(tab.id)}
                      aria-label={`Fermer ${tab.title}`}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded transition-colors hover:bg-neutral-200 hover:text-neutral-900 dark:hover:bg-[#282E3B] dark:hover:text-white ${
                        isActive ? 'opacity-80' : 'opacity-0 group-hover:opacity-80 focus:opacity-100'
                      }`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}

              {tabs.length < MAX_TABS && (
                <button
                  type="button"
                  onClick={() => openNewTab(DEFAULT_HOME_URL)}
                  title="Nouvel onglet (Ctrl+T)"
                  aria-label="Ouvrir un nouvel onglet"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1C202A] dark:hover:text-white"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Single Primary Header Action Cluster */}
            <div className="flex shrink-0 items-center gap-1.5">
              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  type="button"
                  onClick={handleInstallPWA}
                  className="hidden h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-600 px-3 text-xs font-medium text-white transition-colors hover:bg-rose-500 sm:inline-flex"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Installer</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowTvModal(true)}
                aria-label="Application Android TV (APK)"
                title="Exporter en application Android TV (APK)"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
              >
                <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">TV / APK</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerSection('bookmarks');
                  setDrawerOpen(true);
                }}
                aria-label="Ouvrir la bibliothèque et l'affichage"
                title="Favoris et affichage"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
              >
                <PanelRight className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Menu</span>
              </button>
            </div>
          </div>

          {/* Slim Address & Navigation Bar */}
          <div className="flex h-12 items-center gap-1.5 border-t border-neutral-100 px-2.5 sm:gap-2 sm:px-4 dark:border-[#1A1E26]">
            {/* Navigation controls (hidden on tiny mobile, available in bottom thumb bar) */}
            <div className="hidden shrink-0 items-center gap-0.5 md:flex">
              <button
                type="button"
                onClick={goBack}
                disabled={!canGoBack}
                title="Précédent"
                aria-label="Page précédente"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goForward}
                disabled={!canGoForward}
                title="Suivant"
                aria-label="Page suivante"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30 disabled:hover:bg-transparent dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
              >
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={reloadActiveTab}
                title="Recharger"
                aria-label="Recharger la page"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
              >
                <RotateCw
                  className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => activeTab && navigateTab(activeTab.id, DEFAULT_HOME_URL)}
                title="Accueil (french-stream.net)"
                aria-label="Retour à l'accueil"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
              >
                <Home className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Unified Address Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (activeTab) navigateTab(activeTab.id, addressInput);
              }}
              className="relative min-w-0 flex-1"
            >
              <div
                className={`flex h-9 items-center gap-2 rounded-lg border bg-neutral-100/90 px-3 transition-colors dark:bg-[#0B0D11] ${
                  addressError
                    ? 'border-rose-500'
                    : isAddressFocused
                      ? 'border-rose-500/80 ring-2 ring-rose-500/15'
                      : 'border-transparent hover:border-neutral-300 dark:border-[#20242E] dark:hover:border-[#2D3341]'
                }`}
              >
                {isHttps ? (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Unlock className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                )}
                <input
                  ref={addressRef}
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={addressInput}
                  onFocus={(e) => {
                    setIsAddressFocused(true);
                    e.currentTarget.select();
                  }}
                  onBlur={() => setIsAddressFocused(false)}
                  onChange={(e) => {
                    setAddressInput(e.target.value);
                    if (addressError) setAddressError(null);
                  }}
                  placeholder="Saisissez un site web (ex. french-stream.net)"
                  aria-label="Adresse du site web"
                  className="min-w-0 flex-1 bg-transparent font-mono text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
                <button
                  type="button"
                  onClick={handleToggleBookmarkCurrent}
                  title={isBookmarked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  aria-label={isBookmarked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-neutral-400 transition-colors hover:text-rose-500"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-rose-500 text-rose-500' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
              {addressError && (
                <div className="absolute top-10 left-0 z-30 rounded-lg border border-rose-500/30 bg-white px-3 py-1.5 text-xs text-rose-600 shadow-lg dark:bg-[#171A22] dark:text-rose-400">
                  {addressError}
                </div>
              )}
            </form>

            {/* Right Utility Actions */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setDrawerSection('shield');
                  setDrawerOpen(true);
                }}
                title={
                  shield.enabled
                    ? 'Bouclier anti-pubs et traceurs actif'
                    : 'Bouclier anti-pubs en pause'
                }
                aria-label="Ouvrir le bouclier anti-pubs et traceurs"
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-medium transition-colors ${
                  shield.enabled
                    ? 'text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1C202A] dark:hover:text-white'
                }`}
              >
                {shield.enabled ? (
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden lg:inline">
                  {shield.enabled ? 'Bouclier' : 'Pause'}
                </span>
              </button>
              {activeTab && (
                <a
                  href={getSafeHref(activeTab.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Ouvrir dans un nouvel onglet"
                  className="hidden h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-900 sm:inline-flex dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
                >
                  <span>Ouvrir</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                title={theme === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre'}
                aria-label={theme === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre'}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                title="Mode cinéma / plein écran (Alt+F)"
                aria-label="Activer le mode cinéma"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-[#1C202A] dark:hover:text-white"
              >
                {isBrowserFullscreen || cinemaMode ? (
                  <Minimize2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Subtle Bookmarks Bar */}
          {showBookmarksBar && bookmarks.length > 0 && (
            <div className="no-scrollbar hidden h-8 items-center gap-4 overflow-x-auto border-t border-neutral-100 px-4 text-xs sm:flex dark:border-[#181C24]">
              {bookmarks.map((bm) => {
                const isCurrent = activeTab?.url === bm.url;
                return (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => activeTab && navigateTab(activeTab.id, bm.url)}
                    className={`shrink-0 whitespace-nowrap transition-colors hover:text-neutral-900 dark:hover:text-white ${
                      isCurrent
                        ? 'font-medium text-rose-600 dark:text-rose-400'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {bm.title}
                  </button>
                );
              })}
            </div>
          )}
        </header>
      )}

      {/* Main Embedded Viewport */}
      <main className="relative flex min-h-0 flex-1 flex-col bg-[#ECEEF2] dark:bg-[#080A0D]">
        {/* Indeterminate Loading Progress Strip */}
        {showProgressBar && (
          <div className="pointer-events-none absolute top-0 right-0 left-0 z-30 h-[2px] overflow-hidden bg-transparent">
            <div className="flux-loading-bar h-full w-full bg-rose-500" />
          </div>
        )}

        {/* Cinema Mode Exit Control */}
        {cinemaMode && (
          <button
            type="button"
            onClick={toggleFullscreen}
            className="fixed top-3 right-3 z-40 inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-black/70 px-3 text-xs font-medium text-white backdrop-blur-md transition-opacity hover:bg-black/85"
          >
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quitter</span>
          </button>
        )}

        {/* Keep each tab viewport mounted for zero-reload instant switching */}
        {tabs.map((tab) => {
          const isCurrent = tab.id === activeTab?.id;
          const status = tab.embedStatus;
          const shouldRenderIframe = tab.forceEmbed || status.state === 'embeddable';
          const showForceHint =
            tab.forceEmbed &&
            (status.state === 'blocked' || status.state === 'unknown') &&
            !dismissedForceBannerForTab[tab.id];

          return (
            <div
              key={tab.id}
              className={`relative min-h-0 flex-1 flex-col ${isCurrent ? 'flex' : 'hidden'}`}
            >
              {showForceHint && !cinemaMode && (
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/20 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex min-w-0 items-center gap-2">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      Si la page reste blanche, {getDomainLabel(tab.url)} bloque l'affichage intégré.
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={getSafeHref(tab.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 whitespace-nowrap font-medium underline underline-offset-2 hover:opacity-80"
                    >
                      <span>Ouvrir le site</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedForceBannerForTab((prev) => ({ ...prev, [tab.id]: true }))
                      }
                      aria-label="Masquer ce message"
                      className="rounded p-0.5 hover:bg-amber-500/20"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              <div className={`relative min-h-0 flex-1 ${viewportWidthClass}`}>
                {status.state === 'checking' && !tab.forceEmbed && (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#F5F6F8] px-6 text-center dark:bg-[#0B0D11]">
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-rose-500 dark:border-[#2A2F3D] dark:border-t-rose-500" />
                    <div className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
                      Ouverture de {getDomainLabel(tab.url)}…
                    </div>
                  </div>
                )}

                {!shouldRenderIframe && status.state !== 'checking' && (
                  <EmbedFallback
                    url={tab.url}
                    embedStatus={status}
                    bookmarks={bookmarks}
                    onForceEmbed={forceEmbedActiveTab}
                    onRetryCheck={() => void checkEmbedForTab(tab.id, tab.url)}
                    onNavigate={(url) => navigateTab(tab.id, url)}
                  />
                )}

                {shouldRenderIframe && (
                  <iframe
                    key={`${tab.id}-${tab.reloadKey}-${getShieldSignature(shield)}`}
                    src={getSafeHref(tab.url)}
                    title={tab.title}
                    sandbox={buildIframeSandbox(shield)}
                    allow={STRICT_IFRAME_ALLOW}
                    referrerPolicy={
                      shield.enabled && shield.stripTrackers
                        ? 'no-referrer'
                        : 'no-referrer-when-downgrade'
                    }
                    loading="eager"
                    onLoad={() => {
                      setTabs((prev) =>
                        prev.map((item) =>
                          item.id === tab.id ? { ...item, iframeLoaded: true } : item,
                        ),
                      );
                    }}
                    className="h-full w-full border-0 bg-white"
                  />
                )}
              </div>
            </div>
          );
        })}
      </main>

      {/* Mobile Thumb-Zone Bottom Bar */}
      {!cinemaMode && (
        <nav
          aria-label="Navigation rapide"
          className="flex h-14 shrink-0 items-center justify-around border-t border-neutral-200 bg-white px-2 pb-[env(safe-area-inset-bottom)] md:hidden dark:border-[#1E222B] dark:bg-[#101319]"
        >
          <button
            type="button"
            onClick={goBack}
            disabled={!canGoBack}
            aria-label="Page précédente"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-600 disabled:opacity-30 dark:text-neutral-300"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={!canGoForward}
            aria-label="Page suivante"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-600 disabled:opacity-30 dark:text-neutral-300"
          >
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={reloadActiveTab}
            aria-label="Recharger la page"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-600 dark:text-neutral-300"
          >
            <RotateCw
              className={`h-5 w-5 ${isChecking ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerSection('shield');
              setDrawerOpen(true);
            }}
            aria-label="Bouclier anti-pubs et traceurs"
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl ${
              shield.enabled
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-neutral-500 dark:text-neutral-400'
            }`}
          >
            {shield.enabled ? (
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldOff className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerSection('bookmarks');
              setDrawerOpen(true);
            }}
            aria-label="Favoris"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-neutral-600 dark:text-neutral-300"
          >
            <Bookmark className="h-5 w-5" aria-hidden="true" />
          </button>
          {activeTab && (
            <a
              href={getSafeHref(activeTab.url)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Ouvrir dans un nouvel onglet"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-rose-600 dark:text-rose-400"
            >
              <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
            </a>
          )}
        </nav>
      )}

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-16 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg md:bottom-4"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Hors ligne — vérifiez votre connexion.</span>
        </div>
      )}

      {/* Slide-Over Library & Display Drawer */}
      <SideDrawer
        open={drawerOpen}
        section={drawerSection}
        onSectionChange={setDrawerSection}
        onClose={() => setDrawerOpen(false)}
        bookmarks={bookmarks}
        history={history}
        shield={shield}
        shieldStats={shieldStats}
        viewportPreset={viewportPreset}
        theme={theme}
        showBookmarksBar={showBookmarksBar}
        autoForceEmbed={autoForceEmbed}
        canInstallPWA={isInstallable}
        isIOS={isIOS}
        isInstalledPWA={isInstalled}
        onInstallPWA={handleInstallPWA}
        onUpdateShield={(patch) => setShield((prev) => ({ ...prev, ...patch }))}
        onAddCustomDomain={(domain) =>
          setShield((prev) =>
            prev.customBlockedDomains.includes(domain)
              ? prev
              : { ...prev, customBlockedDomains: [...prev.customBlockedDomains, domain] },
          )
        }
        onRemoveCustomDomain={(domain) =>
          setShield((prev) => ({
            ...prev,
            customBlockedDomains: prev.customBlockedDomains.filter((d) => d !== domain),
          }))
        }
        onClearShieldStats={() => setShieldStats(EMPTY_SHIELD_STATS)}
        onOpenBookmark={(url, inNewTab) => {
          if (inNewTab) openNewTab(url);
          else if (activeTab) navigateTab(activeTab.id, url);
        }}
        onAddBookmark={handleAddBookmark}
        onRemoveBookmark={handleRemoveBookmark}
        onOpenHistory={(url) => activeTab && navigateTab(activeTab.id, url)}
        onRemoveHistory={(id) => setHistory((prev) => prev.filter((item) => item.id !== id))}
        onClearHistory={() => setHistory([])}
        onViewportPresetChange={setViewportPreset}
        onThemeChange={setTheme}
        onToggleBookmarksBar={() => setShowBookmarksBar((prev) => !prev)}
        onToggleAutoForceEmbed={() => setAutoForceEmbed((prev) => !prev)}
        onOpenTvModal={() => {
          setDrawerOpen(false);
          setShowTvModal(true);
        }}
      />

      <AndroidTvModal
        open={showTvModal}
        initialUrl={activeTab?.url ?? DEFAULT_HOME_URL}
        customBlockedDomains={shield.customBlockedDomains}
        onClose={() => setShowTvModal(false)}
      />

      <PWAInstallModal open={showIOSModal} onClose={() => setShowIOSModal(false)} />
    </div>
  );
}
