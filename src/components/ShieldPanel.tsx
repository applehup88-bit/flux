import { useState } from 'react';
import { Plus, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import type { ShieldSettings, ShieldStats } from '../types';
import { KNOWN_AD_TRACKER_DOMAINS, normalizeDomainEntry } from '../utils/adblock';
import { formatRelativeTime } from '../utils/url';

interface ShieldPanelProps {
  shield: ShieldSettings;
  stats: ShieldStats;
  onUpdateShield: (patch: Partial<ShieldSettings>) => void;
  onAddCustomDomain: (domain: string) => void;
  onRemoveCustomDomain: (domain: string) => void;
  onClearStats: () => void;
}

export function ShieldPanel({
  shield,
  stats,
  onUpdateShield,
  onAddCustomDomain,
  onRemoveCustomDomain,
  onClearStats,
}: ShieldPanelProps) {
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState<string | null>(null);

  const handleAddDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeDomainEntry(domainInput);
    if (!normalized) {
      setDomainError('Saisissez un domaine valide (ex. regie-pub.com).');
      return;
    }
    onAddCustomDomain(normalized);
    setDomainInput('');
    setDomainError(null);
  };

  const activeRuleCount = KNOWN_AD_TRACKER_DOMAINS.length + shield.customBlockedDomains.length;

  return (
    <div className="space-y-5">
      {/* Master Switch */}
      <div className="flex items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-[#252A36] dark:bg-[#161922]">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
              shield.enabled
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-neutral-200 text-neutral-500 dark:bg-[#222733] dark:text-neutral-400'
            }`}
          >
            {shield.enabled ? (
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldOff className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-neutral-900 dark:text-white">
              {shield.enabled ? 'Bouclier actif' : 'Bouclier en pause'}
            </div>
            <div className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
              {activeRuleCount} domaines filtrés
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onUpdateShield({ enabled: !shield.enabled })}
          className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            shield.enabled
              ? 'bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200'
              : 'bg-rose-600 text-white hover:bg-rose-500'
          }`}
        >
          {shield.enabled ? 'Couper' : 'Activer'}
        </button>
      </div>

      {/* Real Session Counters */}
      <div className="grid grid-cols-2 gap-4 border-b border-neutral-200 pb-4 dark:border-[#20242E]">
        <div>
          <div className="text-2xl font-semibold tracking-tight text-neutral-900 tabular-nums dark:text-white">
            {stats.blockedNavigationsCount}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Liens pub bloqués
          </div>
        </div>
        <div>
          <div className="text-2xl font-semibold tracking-tight text-neutral-900 tabular-nums dark:text-white">
            {stats.strippedParamsCount}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Traceurs URL retirés
          </div>
        </div>
      </div>

      {/* Toggle Controls */}
      <div
        className={`divide-y divide-neutral-200 border-b border-neutral-200 transition-opacity dark:divide-[#20242E] dark:border-[#20242E] ${
          shield.enabled ? 'opacity-100' : 'opacity-50'
        }`}
      >
        <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
          <div>
            <div className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              Pop-ups &amp; redirections
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Bloque fenêtres pub, onglets forcés et téléchargements auto
            </div>
          </div>
          <input
            type="checkbox"
            disabled={!shield.enabled}
            checked={shield.blockPopups}
            onChange={() => onUpdateShield({ blockPopups: !shield.blockPopups })}
            className="h-4 w-4 shrink-0 accent-emerald-600"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
          <div>
            <div className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              Anti-pistage URL &amp; référent
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Retire utm, fbclid, gclid et masque l’origine (no-referrer)
            </div>
          </div>
          <input
            type="checkbox"
            disabled={!shield.enabled}
            checked={shield.stripTrackers}
            onChange={() => onUpdateShield({ stripTrackers: !shield.stripTrackers })}
            className="h-4 w-4 shrink-0 accent-emerald-600"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
          <div>
            <div className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              Bloquer les régies pub connues
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Stoppe les redirections vers des domaines publicitaires
            </div>
          </div>
          <input
            type="checkbox"
            disabled={!shield.enabled}
            checked={shield.blockKnownDomains}
            onChange={() => onUpdateShield({ blockKnownDomains: !shield.blockKnownDomains })}
            className="h-4 w-4 shrink-0 accent-emerald-600"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
          <div>
            <div className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              Couper les scripts (mode strict)
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Zéro script pub ni tracker — peut désactiver les lecteurs vidéo
            </div>
          </div>
          <input
            type="checkbox"
            disabled={!shield.enabled}
            checked={shield.blockScripts}
            onChange={() => onUpdateShield({ blockScripts: !shield.blockScripts })}
            className="h-4 w-4 shrink-0 accent-rose-600"
          />
        </label>
      </div>

      {/* Custom Domain Blocklist */}
      <div className="space-y-2.5">
        <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
          Bloquer un domaine supplémentaire
        </div>
        <form onSubmit={handleAddDomain} className="flex gap-2">
          <input
            type="text"
            value={domainInput}
            onChange={(e) => {
              setDomainInput(e.target.value);
              if (domainError) setDomainError(null);
            }}
            placeholder="exemple-pub.com"
            className="h-9 min-w-0 flex-1 rounded-lg border border-neutral-200 bg-neutral-50 px-3 font-mono text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-emerald-500 focus:outline-none dark:border-[#252A36] dark:bg-[#0D1015] dark:text-neutral-100"
          />
          <button
            type="submit"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-neutral-900 px-3 text-xs font-medium text-white transition-colors hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ajouter</span>
          </button>
        </form>
        {domainError && (
          <p className="text-xs text-rose-600 dark:text-rose-400">{domainError}</p>
        )}

        {shield.customBlockedDomains.length > 0 && (
          <ul className="divide-y divide-neutral-100 pt-1 dark:divide-[#1D212B]">
            {shield.customBlockedDomains.map((domain) => (
              <li key={domain} className="flex items-center justify-between py-2 text-xs">
                <span className="truncate font-mono text-neutral-700 dark:text-neutral-300">
                  {domain}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveCustomDomain(domain)}
                  aria-label={`Retirer ${domain}`}
                  className="flex h-7 w-7 items-center justify-center rounded text-neutral-400 hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Real Activity Log */}
      <div className="border-t border-neutral-200 pt-4 dark:border-[#20242E]">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Activité récente
          </span>
          {stats.recentEvents.length > 0 && (
            <button
              type="button"
              onClick={onClearStats}
              className="text-xs font-medium text-neutral-500 hover:text-rose-600 dark:text-neutral-400 dark:hover:text-rose-400"
            >
              Réinitialiser
            </button>
          )}
        </div>

        {stats.recentEvents.length === 0 ? (
          <p className="py-2 text-xs text-neutral-500 dark:text-neutral-400">
            Aucun blocage déclenché sur les liens ouverts pour l’instant.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100 dark:divide-[#1D212B]">
            {stats.recentEvents.slice(0, 8).map((ev) => (
              <li key={ev.id} className="py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono font-medium text-neutral-800 dark:text-neutral-200">
                    {ev.domain}
                  </span>
                  <span className="shrink-0 text-neutral-400 tabular-nums">
                    {formatRelativeTime(ev.at)}
                  </span>
                </div>
                <div className="mt-0.5 text-neutral-500 dark:text-neutral-400">{ev.detail}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Honest Browser Sandbox Limitation Note */}
      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs leading-relaxed text-neutral-600 dark:border-[#252A36] dark:bg-[#14171F] dark:text-neutral-400">
        <p className="font-medium text-neutral-800 dark:text-neutral-200">
          À savoir sur les pubs internes
        </p>
        <p className="mt-1">
          Le bouclier bloque nativement les pop-ups, redirections forcées, téléchargements
          automatiques, capteurs et traceurs d’URL. Par sécurité du navigateur, une page web ne peut
          pas filtrer les bannières chargées à l’intérieur d’un site tiers : pour supprimer aussi les
          pubs intégrées au lecteur, utilisez un bloqueur système ou navigateur (uBlock Origin,
          Brave ou AdGuard DNS).
        </p>
      </div>
    </div>
  );
}
