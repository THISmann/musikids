import { z } from "zod";

/**
 * Point d'import unique de zod. `jitless` empêche zod de tester
 * `new Function()` au premier schéma, ce que la CSP (Trusted Types)
 * signalerait comme une violation. Les messages par défaut sont en français.
 */
z.config(z.locales.fr());
z.config({ jitless: true });

export { z };
