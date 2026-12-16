import { env } from "../../config/env";
import type { ApiClient } from "./ApiClient";
import { HttpApiClient } from "./httpClient";
import { MockApiClient } from "./mock/MockApiClient";

/**
 * Instance unique du client, choisie par `VITE_API_MODE`. La comparaison
 * porte sur la valeur remplacée au build : en mode http, le serveur simulé
 * (et ses comptes de démonstration) est retiré du bundle.
 */
export const api: ApiClient =
  import.meta.env.VITE_API_MODE === "http" ? new HttpApiClient(env.apiUrl, env.liveUrl) : new MockApiClient();

export * from "./ApiClient";
export type { EndpointInput, EndpointName, EndpointOutput } from "./endpoints";
