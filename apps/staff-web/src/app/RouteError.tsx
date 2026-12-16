import { isRouteErrorResponse, useRouteError } from "react-router";
import { Illustration } from "../ui/components/Icon";

/** Erreur inattendue d'un écran : message simple, jamais de détail technique affiché. */
export function RouteError() {
  const error = useRouteError();
  if (!isRouteErrorResponse(error)) console.error(error);
  return (
    <main id="main" className="center-screen">
      <div className="col gap-12 center" style={{ alignItems: "center", maxWidth: 420, padding: 24 }}>
        <Illustration name="mascot" width={96} height={112} />
        <h1 className="t-display" style={{ fontSize: 28 }}>
          Une fausse note…
        </h1>
        <p className="t13 muted">Cet écran a rencontré un problème. Vos données ne sont pas perdues.</p>
        <button type="button" className="wbtn pri" onClick={() => window.location.assign("/")}>
          Revenir à l'accueil
        </button>
      </div>
    </main>
  );
}

export function NotFoundPage() {
  return (
    <main id="main" className="center-screen">
      <div className="col gap-12 center" style={{ alignItems: "center", maxWidth: 420, padding: 24 }}>
        <Illustration name="mascot" width={96} height={112} />
        <h1 className="t-display" style={{ fontSize: 28 }}>
          Page introuvable
        </h1>
        <p className="t13 muted">Cette adresse ne correspond à aucun écran de l'espace MusiKids.</p>
        <a className="wbtn pri" href="/">
          Revenir à l'accueil
        </a>
      </div>
    </main>
  );
}
