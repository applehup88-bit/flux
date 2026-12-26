import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Globe,
  Play,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import type { BookmarkItem, EmbedStatus } from '../types';
import { getDomainLabel, getSafeHref } from '../utils/url';

interface EmbedFallbackProps {
  url: string;
  embedStatus: EmbedStatus;
  bookmarks: BookmarkItem[];
  onForceEmbed: () => void;
  onRetryCheck: () => void;
  onNavigate: (url: string) => void;
}

export function EmbedFallback({
  url,
  embedStatus,
  bookmarks,
  onForceEmbed,
  onRetryCheck,
  onNavigate,
}: EmbedFallbackProps) {
  const [copied, setCopied] = useState(false);
  const domain = getDomainLabel(url);
  const safeHref = getSafeHref(url);

  const isUnreachable = embedStatus.reason === 'unreachable';
  const isInvalid = embedStatus.reason === 'invalid-url';
  const isBlocked = embedStatus.state === 'blocked' && !isInvalid;

  let heading = `Ouvrir ${domain}`;
  let description =
    "Ce site refuse l'affichage intégré dans une autre fenêtre pour des raisons de sécurité du navigateur.";

  if (isUnreachable) {
    heading = `Connexion à ${domain} interrompue`;
    description =
      embedStatus.message ||
      "La vérification rapide depuis le serveur n'a pas abouti. Vous pouvez ouvrir le site directement ou tenter l'affichage intégré.";
  } else if (isInvalid) {
    heading = 'Adresse non prise en charge';
    description =
      embedStatus.message ||
      'Vérifiez le format du lien saisi (exemple : https://french-stream.net).';
  } else if (isBlocked) {
    heading = `${domain} limite l'affichage intégré`;
    description =
      "Ce site envoie une restriction empêchant son ouverture dans un cadre intégré. Lancez-le directement en plein onglet pour une expérience fluide et complète.";
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(safeHref);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#F5F6F8] px-6 py-10 dark:bg-[#0B0D11]">
      <div className="w-full max-w-xl">
        <div className="rounded-2xl border border-neutral-200 bg-white p-7 dark:border-[#232732] dark:bg-[#13161C] sm:p-9">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            {isUnreachable ? (
              <WifiOff className="h-5 w-5" aria-hidden="true" />
            ) : isBlocked ? (
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Globe className="h-5 w-5" aria-hidden="true" />
            )}
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-neutral-900 text-balance dark:text-neutral-50 sm:text-2xl">
            {heading}
          </h1>

          <p className="mt-2.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            {description}
          </p>

          {(embedStatus.headerDetail || embedStatus.status || embedStatus.responseTimeMs) && (
            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
              {embedStatus.headerDetail && <span>{embedStatus.headerDetail}</span>}
              {embedStatus.headerDetail && (embedStatus.status || embedStatus.responseTimeMs) && (
                <span aria-hidden="true">·</span>
              )}
              {embedStatus.status && <span>HTTP {embedStatus.status}</span>}
              {embedStatus.status && embedStatus.responseTimeMs && (
                <span aria-hidden="true">·</span>
              )}
              {embedStatus.responseTimeMs && <span>{embedStatus.responseTimeMs} ms</span>}
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {!isInvalid && (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-rose-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
              >
                <span>Ouvrir le site</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            )}

            {!isInvalid && (
              <button
                type="button"
                onClick={onForceEmbed}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-300 bg-transparent px-4 py-2.5 text-sm font-medium text-neutral-800 transition-colors duration-150 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:border-[#2C313E] dark:text-neutral-200 dark:hover:bg-[#1B1F28]"
              >
                <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Essayer ici quand même</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium text-neutral-600 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:text-neutral-400 dark:hover:bg-[#1B1F28] dark:hover:text-neutral-100"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  <span>Copié</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copier</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRetryCheck}
              aria-label="Revérifier le site"
              title="Revérifier"
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg text-neutral-500 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:text-neutral-400 dark:hover:bg-[#1B1F28] dark:hover:text-neutral-100"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {bookmarks.length > 0 && (
          <div className="mt-6 px-1">
            <h2 className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Accès rapides
            </h2>
            <div className="mt-2.5 divide-y divide-neutral-200 dark:divide-[#20242E]">
              {bookmarks.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate(item.url)}
                    className="min-w-0 flex-1 text-left transition-colors hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <div className="truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      {item.title}
                    </div>
                    <div className="truncate font-mono text-xs text-neutral-500 dark:text-neutral-500">
                      {getDomainLabel(item.url)}
                    </div>
                  </button>
                  <a
                    href={getSafeHref(item.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Ouvrir ${item.title} dans un nouvel onglet`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-200/70 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-[#1B1F28] dark:hover:text-neutral-100"
                  >
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
