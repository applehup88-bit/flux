import { useState } from 'react';
import { Check, Download, Tv, X } from 'lucide-react';
import { getSafeHref, normalizeHttpUrl } from '../utils/url';

interface AndroidTvModalProps {
  open: boolean;
  initialUrl: string;
  customBlockedDomains: string[];
  onClose: () => void;
}

export function AndroidTvModal({
  open,
  initialUrl,
  customBlockedDomains,
  onClose,
}: AndroidTvModalProps) {
  const [startUrl, setStartUrl] = useState(getSafeHref(initialUrl));
  const [urlError, setUrlError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  if (!open) return null;

  const handleDownload = (e: React.FormEvent) => {
    e.preventDefault();
    const check = normalizeHttpUrl(startUrl);
    if ('error' in check) {
      setUrlError(check.error);
      return;
    }
    setUrlError(null);

    const params = new URLSearchParams({ url: check.url });
    if (customBlockedDomains.length > 0) {
      params.set('domains', customBlockedDomains.join(','));
    }

    const link = document.createElement('a');
    link.href = `/api/download-android-tv?${params.toString()}`;
    link.download = 'FluxWeb-AndroidTV.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();

    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Fermer"
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="android-tv-title"
        className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl dark:border-[#232732] dark:bg-[#13161C] dark:text-neutral-100"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Tv className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="android-tv-title" className="text-base font-semibold tracking-tight">
                Application Android TV (APK)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Android TV · Google TV · Fire TV
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-[#1B1F28]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          La compilation binaire <code className="font-mono text-xs">.apk</code> ne peut pas être
          exécutée directement dans cet environnement web. Téléchargez le projet natif{' '}
          <strong>FluxWeb TV</strong> prêt à compiler avec bloqueur de pubs et traceurs intégré
          directement dans la WebView TV.
        </p>

        <form onSubmit={handleDownload} className="mt-5 space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Site ouvert au lancement sur la TV
            </span>
            <input
              type="text"
              value={startUrl}
              onChange={(e) => {
                setStartUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="https://french-stream.net/"
              className="mt-1.5 h-10 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 font-mono text-xs text-neutral-900 focus:border-rose-500 focus:outline-none dark:border-[#262B38] dark:bg-[#0B0D11] dark:text-neutral-100"
            />
          </label>
          {urlError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{urlError}</p>
          )}
          <div className="text-xs text-neutral-500 tabular-nums dark:text-neutral-400">
            Inclut le bloqueur natif (58+ régies pub +{' '}
            {customBlockedDomains.length} domaine{customBlockedDomains.length > 1 ? 's' : ''}{' '}
            ajouté{customBlockedDomains.length > 1 ? 's' : ''}), anti pop-up et vidéo plein écran.
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition-colors hover:bg-rose-500"
          >
            {downloaded ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Projet téléchargé (FluxWeb-AndroidTV.zip)</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Télécharger le projet Android TV (.zip)</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-6 border-t border-neutral-200 pt-4 dark:border-[#20242E]">
          <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            Obtenir le fichier APK en 2 minutes (sans Android Studio)
          </h4>
          <ol className="mt-2.5 space-y-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
            <li className="flex gap-2.5">
              <span className="font-mono font-medium text-neutral-400 tabular-nums">1.</span>
              <span>
                Décompressez le ZIP puis envoyez le dossier sur un nouveau dépôt{' '}
                <strong className="font-medium text-neutral-800 dark:text-neutral-200">
                  GitHub
                </strong>{' '}
                (le workflow <code className="font-mono">build-apk.yml</code> est déjà prêt).
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono font-medium text-neutral-400 tabular-nums">2.</span>
              <span>
                Allez dans <strong className="font-medium text-neutral-800 dark:text-neutral-200">Actions</strong>{' '}
                → <strong className="font-medium text-neutral-800 dark:text-neutral-200">Build FluxWeb TV APK</strong>{' '}
                → téléchargez <code className="font-mono">app-debug.apk</code>.
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="font-mono font-medium text-neutral-400 tabular-nums">3.</span>
              <span>
                Sur la TV, autorisez les sources inconnues et installez l’APK via{' '}
                <strong className="font-medium text-neutral-800 dark:text-neutral-200">
                  Send Files to TV
                </strong>{' '}
                ou <strong className="font-medium text-neutral-800 dark:text-neutral-200">Downloader</strong>.
              </span>
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
