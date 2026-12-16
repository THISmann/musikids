import { registerSW } from "virtual:pwa-register";

/**
 * Enregistre le service worker (cache hors ligne). Une nouvelle version
 * attend que l'app soit fermée pour s'installer : jamais de rechargement
 * au milieu d'un exercice ou d'un quiz en direct.
 */
export function registerServiceWorker(): void {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  registerSW({
    immediate: true,
    onRegisterError(error: unknown) {
      console.error("Service worker non enregistré", error);
    },
  });
}
