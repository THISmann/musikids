import { ButtonLink } from "../ui/components/Button";
import { Mascot } from "../ui/components/Icon";

export default function NotFoundPage() {
  return (
    <main id="main" className="screen bg-soft">
      <div className="content narrow center" style={{ justifyContent: "center" }}>
        <Mascot size={100} />
        <h1 className="t-h1 mt-16">Cette page s'est envolée</h1>
        <p className="t-body muted mt-8">Elle n'existe pas ou plus.</p>
        <div className="actions">
          <ButtonLink to="/accueil">Retour à l'accueil</ButtonLink>
        </div>
      </div>
    </main>
  );
}
