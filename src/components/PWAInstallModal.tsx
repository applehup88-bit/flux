import { Share, X } from 'lucide-react';

interface PWAInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export function PWAInstallModal({ open, onClose }: PWAInstallModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Fermer"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-title"
        className="relative w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl dark:border-[#232732] dark:bg-[#13161C] dark:text-neutral-100"
      >
        <div className="flex items-start justify-between gap-4">
          <h3 id="ios-install-title" className="text-base font-semibold tracking-tight">
            Installer sur iPhone / iPad
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-[#1B1F28]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <ol className="mt-4 space-y-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          <li className="flex items-start gap-3">
            <span className="font-mono text-xs font-medium text-neutral-400 tabular-nums">1.</span>
            <span>
              Touchez le bouton{' '}
              <strong className="inline-flex items-center gap-1 font-medium text-neutral-900 dark:text-white">
                Partager <Share className="h-3.5 w-3.5" aria-hidden="true" />
              </strong>{' '}
              dans la barre Safari.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="font-mono text-xs font-medium text-neutral-400 tabular-nums">2.</span>
            <span>
              Faites défiler et choisissez{' '}
              <strong className="font-medium text-neutral-900 dark:text-white">
                Sur l'écran d'accueil
              </strong>
              .
            </span>
          </li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="mt-6 min-h-[42px] w-full rounded-lg bg-neutral-900 text-sm font-medium text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
        >
          Compris
        </button>
      </div>
    </div>
  );
}
