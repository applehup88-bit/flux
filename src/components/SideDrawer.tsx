import { useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Clock,
  Download,
  Monitor,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type {
  BookmarkItem,
  HistoryEntry,
  ShieldSettings,
  ShieldStats,
  ThemeMode,
  ViewportPreset,
} from '../types';
import {
  formatRelativeTime,
  getDomainLabel,
  getSafeHref,
  normalizeHttpUrl,
} from '../utils/url';
import { ShieldPanel } from './ShieldPanel';

export type DrawerSection = 'shield' | 'bookmarks' | 'history' | 'settings';

interface SideDrawerProps {
  open: boolean;
  section: DrawerSection;
  onSectionChange: (section: DrawerSection) => void;
  onClose: () => void;
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
  shield: ShieldSettings;
  shieldStats: ShieldStats;
  viewportPreset: ViewportPreset;
  theme: ThemeMode;
  showBookmarksBar: boolean;
  autoForceEmbed: boolean;
  canInstallPWA: boolean;
  isIOS: boolean;
  isInstalledPWA: boolean;
  onInstallPWA: () => void;
  onUpdateShield: (patch: Partial<ShieldSettings>) => void;
  onAddCustomDomain: (domain: string) => void;
  onRemoveCustomDomain: (domain: string) => void;
  onClearShieldStats: () => void;
  onOpenBookmark: (url: string, inNewTab?: boolean) => void;
  onAddBookmark: (title: string, url: string) => void;
  onRemoveBookmark: (id: string) => void;
  onOpenHistory: (url: string) => void;
  onRemoveHistory: (id: string) => void;
  onClearHistory: () => void;
  onViewportPresetChange: (preset: ViewportPreset) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onToggleBookmarksBar: () => void;
  onToggleAutoForceEmbed: () => void;
  onOpenTvModal: () => void;
}

export function SideDrawer({
  open,
  section,
  onSectionChange,
  onClose,
  bookmarks,
  history,
  shield,
  shieldStats,
  viewportPreset,
  theme,
  showBookmarksBar,
  autoForceEmbed,
  canInstallPWA,
  isIOS,
  isInstalledPWA,
  onInstallPWA,
  onUpdateShield,
  onAddCustomDomain,
  onRemoveCustomDomain,
  onClearShieldStats,
  onOpenBookmark,
  onAddBookmark,
  onRemoveBookmark,
  onOpenHistory,
  onRemoveHistory,
  onClearHistory,
  onViewportPresetChange,
  onThemeChange,
  onToggleBookmarksBar,
  onToggleAutoForceEmbed,
  onOpenTvModal,
}: SideDrawerProps) {
  const [query, setQuery] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  if (!open) return null;

  const trimmedQuery = query.trim().toLowerCase();
  const filteredBookmarks = bookmarks.filter(
    (b) =>
      !trimmedQuery ||
      b.title.toLowerCase().includes(trimmedQuery) ||
      b.url.toLowerCase().includes(trimmedQuery),
  );
  const filteredHistory = history.filter(
    (h) =>
      !trimmedQuery ||
      h.title.toLowerCase().includes(trimmedQuery) ||
      h.url.toLowerCase().includes(trimmedQuery),
  );

  const handleSubmitBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    const result = normalizeHttpUrl(newUrl);
    if ('error' in result) {
      setFormError(result.error);
      return;
    }
    const label = newTitle.trim() || getDomainLabel(result.url);
    onAddBookmark(label, result.url);
    setNewTitle('');
    setNewUrl('');
    setFormError(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Fermer le panneau"
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Bouclier, favoris et affichage"
        className="relative flex h-full w-full max-w-md flex-col border-l border-neutral-200 bg-white text-neutral-900 shadow-2xl dark:border-[#232732] dark:bg-[#11141A] dark:text-neutral-100"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-neutral-200 px-4 dark:border-[#20242E]">
          <h2 className="text-sm font-semibold tracking-tight">FluxWeb</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1B1F28] dark:hover:text-neutral-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="shrink-0 px-4 pt-3">
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-[#181B23]">
            {(
              [
                { id: 'shield', label: 'Bouclier', icon: ShieldCheck },
                { id: 'bookmarks', label: 'Favoris', icon: Bookmark },
                { id: 'history', label: 'Historique', icon: Clock },
                { id: 'settings', label: 'Affichage', icon: Settings },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSectionChange(id);
                    setQuery('');
                  }}
                  className={`flex min-h-[36px] items-center justify-center gap-1 whitespace-nowrap rounded-md px-1.5 text-[11px] font-medium transition-colors duration-150 ${
                    active
                      ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#252A36] dark:text-white'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {(section === 'bookmarks' || section === 'history') && (
          <div className="shrink-0 px-4 pt-3">
            <label className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-neutral-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  section === 'bookmarks'
                    ? 'Filtrer les favoris...'
                    : "Rechercher dans l'historique..."
                }
                className="h-9 w-full rounded-lg border border-neutral-200 bg-neutral-50 pl-9 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-rose-500 focus:outline-none dark:border-[#252A36] dark:bg-[#0D1015] dark:text-neutral-100"
              />
            </label>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {section === 'shield' && (
            <ShieldPanel
              shield={shield}
              stats={shieldStats}
              onUpdateShield={onUpdateShield}
              onAddCustomDomain={onAddCustomDomain}
              onRemoveCustomDomain={onRemoveCustomDomain}
              onClearStats={onClearShieldStats}
            />
          )}

          {section === 'bookmarks' && (
            <div className="space-y-5">
              <form onSubmit={handleSubmitBookmark} className="space-y-2.5">
                <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Ajouter un favori
                </div>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Nom (ex. French Stream)"
                  className="h-9 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-rose-500 focus:outline-none dark:border-[#252A36] dark:bg-[#0D1015] dark:text-neutral-100"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newUrl}
                    onChange={(e) => {
                      setNewUrl(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="https://exemple.fr"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-3 font-mono text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-rose-500 focus:outline-none dark:border-[#252A36] dark:bg-[#0D1015] dark:text-neutral-100"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-rose-600 px-3 text-xs font-medium text-white transition-colors hover:bg-rose-500"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ajouter</span>
                  </button>
                </div>
                {formError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{formError}</p>
                )}
              </form>

              <div className="border-t border-neutral-200 pt-4 dark:border-[#20242E]">
                {filteredBookmarks.length === 0 ? (
                  <p className="py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    Aucun favori enregistré pour cette recherche.
                  </p>
                ) : (
                  <ul className="divide-y divide-neutral-100 dark:divide-[#1D212B]">
                    {filteredBookmarks.map((item) => (
                      <li
                        key={item.id}
                        className="group flex items-center justify-between gap-2 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onOpenBookmark(item.url, false);
                            onClose();
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-sm font-medium text-neutral-900 group-hover:text-rose-600 dark:text-neutral-100 dark:group-hover:text-rose-400">
                            {item.title}
                          </div>
                          <div className="truncate font-mono text-xs text-neutral-500 dark:text-neutral-500">
                            {getDomainLabel(item.url)}
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <a
                            href={getSafeHref(item.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Ouvrir dans un nouvel onglet"
                            aria-label={`Ouvrir ${item.title} dans un nouvel onglet`}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1B1F28] dark:hover:text-neutral-100"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onRemoveBookmark(item.id)}
                            title="Supprimer"
                            aria-label={`Supprimer ${item.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {section === 'history' && (
            <div>
              {history.length > 0 && (
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
                    {filteredHistory.length} visite{filteredHistory.length > 1 ? 's' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="text-xs font-medium text-rose-600 transition-colors hover:text-rose-500 dark:text-rose-400"
                  >
                    Tout effacer
                  </button>
                </div>
              )}

              {filteredHistory.length === 0 ? (
                <p className="py-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  Votre historique de navigation local apparaîtra ici.
                </p>
              ) : (
                <ul className="divide-y divide-neutral-100 dark:divide-[#1D212B]">
                  {filteredHistory.map((entry) => (
                    <li
                      key={entry.id}
                      className="group flex items-center justify-between gap-2 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onOpenHistory(entry.url);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-sm font-medium text-neutral-900 group-hover:text-rose-600 dark:text-neutral-100 dark:group-hover:text-rose-400">
                          {entry.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-neutral-500">
                          <span className="truncate font-mono">{getDomainLabel(entry.url)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0 tabular-nums">
                            {formatRelativeTime(entry.visitedAt)}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveHistory(entry.id)}
                        title="Retirer"
                        aria-label="Retirer de l'historique"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-[#1B1F28] dark:hover:text-neutral-100"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {section === 'settings' && (
            <div className="space-y-6">
              <div>
                <div className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Format d'affichage
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-[#181B23]">
                  {(
                    [
                      { id: 'desktop', label: 'Bureau', icon: Monitor },
                      { id: 'tablet', label: 'Tablette', icon: Tablet },
                      { id: 'mobile', label: 'Mobile', icon: Smartphone },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => {
                    const active = viewportPreset === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onViewportPresetChange(id)}
                        className={`flex min-h-[38px] flex-col items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#252A36] dark:text-white'
                            : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Thème
                </div>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-[#181B23]">
                  {(
                    [
                      { id: 'dark', label: 'Sombre' },
                      { id: 'light', label: 'Clair' },
                    ] as const
                  ).map(({ id, label }) => {
                    const active = theme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onThemeChange(id)}
                        className={`min-h-[36px] rounded-md text-xs font-medium transition-colors ${
                          active
                            ? 'bg-white text-neutral-900 shadow-sm dark:bg-[#252A36] dark:text-white'
                            : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-[#20242E] dark:border-[#20242E]">
                <label className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
                  <div>
                    <div className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      Barre des favoris
                    </div>
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      Accès rapide sous la barre d'adresse
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={showBookmarksBar}
                    onChange={onToggleBookmarksBar}
                    className="h-4 w-4 accent-rose-600"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
                  <div>
                    <div className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      Forcer l'affichage intégré
                    </div>
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      Tenter systématiquement le chargement dans la vue
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoForceEmbed}
                    onChange={onToggleAutoForceEmbed}
                    className="h-4 w-4 accent-rose-600"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-[#252A36] dark:bg-[#161922]">
                <div className="flex items-center gap-2 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                  <Tv className="h-4 w-4 text-rose-500" aria-hidden="true" />
                  <span>Application Android TV (APK)</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                  Téléchargez le projet Android TV / Google TV / Fire TV avec bloqueur de pubs et
                  traceurs natif, prêt à compiler en APK.
                </p>
                <button
                  type="button"
                  onClick={onOpenTvModal}
                  className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-100 dark:border-[#2D3341] dark:bg-[#1E222D] dark:text-white dark:hover:bg-[#252B38]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exporter le projet TV</span>
                </button>
              </div>

              {!isInstalledPWA && (canInstallPWA || isIOS) && (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-[#252A36] dark:bg-[#161922]">
                  <div className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    Installer FluxWeb
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    {isIOS
                      ? "Ajoutez FluxWeb à votre écran d'accueil pour l'ouvrir en plein écran comme une application native."
                      : "Installez l'application pour un accès instantané depuis votre bureau ou écran d'accueil."}
                  </p>
                  <button
                    type="button"
                    onClick={onInstallPWA}
                    className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-xs font-medium text-white transition-colors hover:bg-rose-500"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isIOS ? 'Voir comment installer' : "Installer l'application"}</span>
                  </button>
                </div>
              )}

              <div>
                <div className="mb-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  Raccourcis clavier
                </div>
                <dl className="divide-y divide-neutral-100 text-xs dark:divide-[#1D212B]">
                  {[
                    ['Barre d’adresse', 'Ctrl / ⌘ + L'],
                    ['Nouvel onglet', 'Ctrl / ⌘ + T'],
                    ['Recharger', 'Ctrl / ⌘ + R'],
                    ['Mode cinéma', 'Alt + F'],
                    ['Quitter la vue', 'Échap'],
                  ].map(([label, shortcut]) => (
                    <div key={label} className="flex items-center justify-between py-2">
                      <dt className="text-neutral-600 dark:text-neutral-400">{label}</dt>
                      <dd className="font-mono text-neutral-900 tabular-nums dark:text-neutral-200">
                        {shortcut}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
