import { z } from "zod";

/**
 * Point d'entrée unique de zod (import direct interdit par ESLint).
 *
 * Sans `jitless`, zod teste `new Function("")` pour accélérer la validation :
 * la CSP le bloque et Chrome signale une violation Trusted Types. La
 * configuration doit précéder toute validation, d'où ce module : un fichier
 * importé en tête de main.tsx peut être évalué après les autres par le bundler.
 */
z.config({ jitless: true });

export { z };
