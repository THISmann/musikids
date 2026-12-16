/**
 * Trusted Types (CSP `require-trusted-types-for 'script'`).
 *
 * L'application n'injecte jamais de HTML. La politique « default » ne sert
 * que de filet de sécurité pour une éventuelle bibliothèque qui le ferait :
 * elle refuse tout script et tout HTML, et le signale dans la console.
 */
interface TrustedTypesFactory {
  createPolicy(name: string, rules: Record<string, (input: string) => string | null>): unknown;
}

export function installTrustedTypesPolicy(): void {
  const factory = (window as Window & { trustedTypes?: TrustedTypesFactory }).trustedTypes;
  if (!factory) return;
  try {
    factory.createPolicy("default", {
      createHTML: (input) => {
        console.error("Trusted Types : injection HTML refusée", input.slice(0, 80));
        return null;
      },
      createScript: () => null,
      // Seules les URL de script de l'application elle-même sont acceptées.
      createScriptURL: (input) => {
        const url = new URL(input, window.location.href);
        return url.origin === window.location.origin ? url.href : null;
      },
    });
  } catch {
    // Politique déjà créée (rechargement à chaud en développement).
  }
}
