import { isRouteErrorResponse, useRouteError } from "react-router";
import { Button } from "../ui/components/Button";
import { Mascot } from "../ui/components/Icon";

/** Erreur inattendue d'un écran : message simple, jamais de détail technique affiché. */
export function RouteError() {
  const error = useRouteError();
  if (!isRouteErrorResponse(error)) console.error(error);

  return (
    <main id="main" className="screen bg-soft">
      <div className="content narrow center" style={{ justifyContent: "center" }}>
        <Mascot size={100} />
        <h1 className="t-h1 mt-16">Oups, une fausse note !</h1>
        <p className="t-body muted mt-8">Quelque chose ne s'est pas passé comme prévu.</p>
        <div className="actions">
          <Button onClick={() => window.location.assign("/accueil")}>Retour à l'accueil</Button>
        </div>
      </div>
    </main>
  );
}
