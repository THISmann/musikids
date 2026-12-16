import { useCallback, useEffect, useRef, useState } from "react";
import { api, isApiError, type EndpointInput, type EndpointName, type EndpointOutput } from "./api";
import { useSession } from "./session/sessionStore";

/** Un appel refusé pour session expirée renvoie à l'écran de connexion. */
function handleAuthError(error: unknown) {
  if (isApiError(error, "unauthorized")) void useSession.getState().logout("expired");
}

/** Appel typé d'un point d'accès, avec gestion de la session expirée. */
export async function callApi<K extends EndpointName>(name: K, input: EndpointInput<K>): Promise<EndpointOutput<K>> {
  try {
    return await api.call(name, input);
  } catch (error) {
    handleAuthError(error);
    throw error;
  }
}

export interface Query<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  reload: () => Promise<void>;
  /** Remplace localement la donnée (après une mutation qui renvoie l'état à jour). */
  setData: (data: T) => void;
}

interface Loaded<T> {
  key: string | null;
  data: T | undefined;
  error: unknown;
}

/**
 * Charge un point d'accès en lecture. L'entrée est comparée par valeur :
 * un nouvel objet identique ne relance pas l'appel. Pendant un rechargement,
 * la donnée précédente reste affichée.
 */
export function useQuery<K extends EndpointName>(name: K, input: EndpointInput<K> | null): Query<EndpointOutput<K>> {
  const key = input === null ? null : JSON.stringify(input);
  const [state, setState] = useState<Loaded<EndpointOutput<K>>>({ key: null, data: undefined, error: null });
  const sequence = useRef(0);

  const reload = useCallback(async () => {
    if (key === null) return;
    const id = ++sequence.current;
    try {
      const data = await callApi(name, JSON.parse(key) as EndpointInput<K>);
      if (id === sequence.current) setState({ key, data, error: null });
    } catch (error) {
      if (id === sequence.current) setState((s) => ({ key, data: s.key === key ? s.data : undefined, error }));
    }
  }, [name, key]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const current = state.key === key;
  const setData = useCallback((data: EndpointOutput<K>) => setState({ key, data, error: null }), [key]);
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : null,
    loading: key !== null && !current,
    reload,
    setData,
  };
}
