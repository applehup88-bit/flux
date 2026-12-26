# FluxWeb TV — Projet Android TV / Google TV / Fire TV

Application Android TV native (Kotlin + WebView) avec :
- **Bloqueur de pubs et traceurs natif** (`shouldInterceptRequest` + suppression des paramètres `utm_*`, `fbclid`, `gclid`…)
- **Blocage total des fenêtres pop-up et onglets publicitaires** (`onCreateWindow`)
- **Lecture vidéo plein écran** accélérée matériellement
- **Compatible télécommande (D-pad / bouton Retour)** et icône/bannière Leanback TV

## Option 1 — Générer l'APK sans installer Android Studio (GitHub Actions)
1. Créez un dépôt GitHub et envoyez tous les fichiers de ce dossier (y compris `.github/workflows/build-apk.yml`).
2. Ouvrez l'onglet **Actions** → **Build FluxWeb TV APK** → **Run workflow**.
3. Au bout d'environ 2 minutes, téléchargez l'artefact **`FluxWeb-TV-APK`** contenant `app-debug.apk`.

## Option 2 — Compiler en local avec Android Studio
1. Ouvrez ce dossier dans **Android Studio**.
2. Cliquez sur **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. Récupérez le fichier dans `app/build/outputs/apk/debug/app-debug.apk`.

## Installer l'APK sur la TV
1. Sur votre Android TV / Google TV / Fire TV, activez l'installation depuis des **sources inconnues** (pour l'application **Downloader** ou **Send Files to TV**).
2. Transférez `app-debug.apk` sur la TV et lancez l'installation.
3. **FluxWeb TV** apparaît directement sur l'écran d'accueil TV.

## Personnaliser le site ou les domaines bloqués
Modifiez `app/src/main/assets/config.json` avant de compiler :
```json
{
  "startUrl": "https://french-stream.net/",
  "customBlockedDomains": []
}
```
