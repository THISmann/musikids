import { useId, useMemo, useState } from "react";
import { useSession } from "../../services/session/sessionStore";
import { Button } from "../../ui/components/Button";
import { Icon, type IconName } from "../../ui/components/Icon";
import { TopBar } from "../../ui/components/TopBar";

/**
 * Espace parent, derrière un « contrôle parental » (une multiplication).
 * Ce n'est pas une protection de sécurité : il évite seulement qu'un jeune
 * enfant arrive ici par hasard. Les actions sensibles (validation,
 * changement d'images, suppression) passent par le lien envoyé au parent.
 */
export default function ParentPage() {
  const [unlocked, setUnlocked] = useState(false);
  return unlocked ? <ParentInfo /> : <ParentGate onPass={() => setUnlocked(true)} />;
}

function ParentGate({ onPass }: { onPass: () => void }) {
  const [a, b] = useMemo(() => {
    const values = new Uint8Array(2);
    crypto.getRandomValues(values);
    return [6 + ((values[0] ?? 0) % 4), 6 + ((values[1] ?? 0) % 4)];
  }, []);
  const [answer, setAnswer] = useState("");
  const [wrong, setWrong] = useState(false);
  const inputId = useId();

  return (
    <main id="main" className="screen bg-soft">
      <div className="content narrow">
        <TopBar fallback="/commencer" />
        <h1 className="t-h1 mt-8">Espace parent</h1>
        <p className="t-body muted mt-8">Pour continuer, réponds à cette question.</p>
        <form
          className="mt-24"
          onSubmit={(e) => {
            e.preventDefault();
            if (Number(answer) === a * b) onPass();
            else {
              setWrong(true);
              setAnswer("");
            }
          }}
        >
          <label htmlFor={inputId} className="t-h2">
            Combien font {a} × {b} ?
          </label>
          <input
            id={inputId}
            className="input mt-12"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={3}
            value={answer}
            onChange={(e) => setAnswer(e.target.value.replace(/\D/g, ""))}
            aria-invalid={wrong}
            autoComplete="off"
          />
          {wrong && (
            <p className="field-error" role="alert">
              Ce n'est pas la bonne réponse.
            </p>
          )}
          <Button type="submit" block className="mt-24" disabled={!answer}>
            Valider
          </Button>
        </form>
      </div>
    </main>
  );
}

const ITEMS: { icon: IconName; title: string; text: string }[] = [
  { icon: "check", title: "Valider le compte", text: "Par le lien reçu par e-mail à l'inscription (valable 7 jours)." },
  { icon: "lock", title: "Code oublié, images oubliées", text: "Depuis la page de connexion, « J'ai oublié » : vous recevez un lien pour retrouver le code et choisir de nouvelles images." },
  { icon: "bell", title: "Suivre les progrès", text: "Un résumé de la semaine par e-mail, si vous l'avez accepté." },
  { icon: "users", title: "La classe", text: "Seul le professeur ajoute ou retire votre enfant d'une classe, avec son code élève." },
];

function ParentInfo() {
  const profile = useSession((s) => s.profile);
  return (
    <main id="main" className="screen bg-soft">
      <div className="content narrow">
        <TopBar fallback="/commencer" />
        <h1 className="t-h1 mt-8">Espace parent</h1>
        {profile && (
          <p className="t-body muted mt-8">
            Compte de {profile.firstName} · code {profile.code} ·{" "}
            {profile.accountStatus === "active" ? "validé" : "en attente de votre validation"}
          </p>
        )}
        <ul className="card mt-16" style={{ listStyle: "none", padding: "4px 16px" }}>
          {ITEMS.map((item) => (
            <li key={item.title} className="list-row" style={{ alignItems: "flex-start" }}>
              <span className="avatar sm a-mint" style={{ color: "var(--teal-700)" }} aria-hidden="true">
                <Icon name={item.icon} size="sm" />
              </span>
              <span className="meta">
                <b>{item.title}</b>
                <span>{item.text}</span>
              </span>
            </li>
          ))}
        </ul>
        <h2 className="t-h2 mt-24">Vos données</h2>
        <p className="t-cap muted mt-8">
          Nous ne demandons que le prénom, l'âge et un avatar : jamais de nom de famille ni de photo. Les images secrètes ne sont pas
          stockées sur l'appareil. L'audio du micro est analysé sur l'appareil ; seuls les enregistrements de devoirs sont envoyés au
          professeur. Pour exporter ou supprimer les données, écrivez à <b>confidentialite@musikids.example</b>.
        </p>
      </div>
    </main>
  );
}
