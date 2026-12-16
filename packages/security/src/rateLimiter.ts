/**
 * Limiteur d'essais : après `maxAttempts` échecs, la clé est bloquée
 * pendant `lockMs`. Règle du cahier des charges pour la connexion élève :
 * 5 essais, puis 5 minutes de blocage.
 *
 * Les échecs isolés s'oublient : sans nouvel échec pendant `windowMs`
 * (par défaut `lockMs`), le compteur repart de zéro. Sans cela, un
 * compteur par adresse IP (réseau d'une école) finirait par bloquer.
 */
export interface AttemptState {
  failures: number;
  lockedUntil: number;
  /** Date du dernier échec ; absente pour les anciens enregistrements. */
  updatedAt?: number;
}

export interface AttemptStore {
  get(key: string): Promise<AttemptState | undefined>;
  set(key: string, state: AttemptState): Promise<void>;
  delete(key: string): Promise<void>;
}

export type AttemptCheck = { allowed: true; remaining: number } | { allowed: false; retryAfterMs: number };

export interface RateLimiterOptions {
  now?: () => number;
  windowMs?: number;
}

export class RateLimiter {
  private readonly store: AttemptStore;
  private readonly maxAttempts: number;
  private readonly lockMs: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(store: AttemptStore, maxAttempts = 5, lockMs = 5 * 60_000, options: RateLimiterOptions = {}) {
    this.store = store;
    this.maxAttempts = maxAttempts;
    this.lockMs = lockMs;
    this.windowMs = options.windowMs ?? lockMs;
    this.now = options.now ?? Date.now;
  }

  /** État courant, ou `undefined` si le blocage ou la fenêtre d'échecs est expiré. */
  private async current(key: string): Promise<AttemptState | undefined> {
    const state = await this.store.get(key);
    if (!state) return undefined;
    const now = this.now();
    if (state.lockedUntil > now) return state;
    const stale = state.lockedUntil !== 0 || (state.updatedAt !== undefined && now - state.updatedAt > this.windowMs);
    if (!stale) return state;
    await this.store.delete(key);
    return undefined;
  }

  async check(key: string): Promise<AttemptCheck> {
    const state = await this.current(key);
    if (!state) return { allowed: true, remaining: this.maxAttempts };
    if (state.lockedUntil > this.now()) return { allowed: false, retryAfterMs: state.lockedUntil - this.now() };
    return { allowed: true, remaining: this.maxAttempts - state.failures };
  }

  /** Enregistre un échec ; renvoie l'état après coup. */
  async fail(key: string): Promise<AttemptCheck> {
    const state = (await this.current(key)) ?? { failures: 0, lockedUntil: 0 };
    const now = this.now();
    if (state.lockedUntil > now) return { allowed: false, retryAfterMs: state.lockedUntil - now };
    const failures = state.failures + 1;
    if (failures >= this.maxAttempts) {
      await this.store.set(key, { failures, lockedUntil: now + this.lockMs, updatedAt: now });
      return { allowed: false, retryAfterMs: this.lockMs };
    }
    await this.store.set(key, { failures, lockedUntil: 0, updatedAt: now });
    return { allowed: true, remaining: this.maxAttempts - failures };
  }

  async succeed(key: string): Promise<void> {
    await this.store.delete(key);
  }
}

export class MemoryAttemptStore implements AttemptStore {
  private readonly map = new Map<string, AttemptState>();
  get(key: string) {
    return Promise.resolve(this.map.get(key));
  }
  set(key: string, state: AttemptState) {
    this.map.set(key, state);
    return Promise.resolve();
  }
  delete(key: string) {
    this.map.delete(key);
    return Promise.resolve();
  }
}
