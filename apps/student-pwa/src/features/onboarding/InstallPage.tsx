import { useNavigate } from "react-router";
import { useSession } from "../../services/session/sessionStore";
import { Button } from "../../ui/components/Button";
import { Icon, type IconName } from "../../ui/components/Icon";

const STEPS: { n: number; bg: string; text: [string, string, string]; icon: IconName; iconBg: string; iconColor: string }[] = [
  { n: 1, bg: "a-mint", text: ["Touche ", "Partager", ""], icon: "share", iconBg: "var(--mint-100)", iconColor: "var(--teal-700)" },
  { n: 2, bg: "a-peach", text: ["Choisis ", "« Sur l'écran d'accueil »", ""], icon: "plus-sq", iconBg: "#FFF3EB", iconColor: "var(--wood-500)" },
  { n: 3, bg: "a-pink", text: ["Touche ", "Ajouter", ", puis ouvre l'icône"], icon: "music", iconBg: "#FDEFF0", iconColor: "var(--rose-600)" },
];

/** 1.2 Tutoriel d'installation sur iPhone et iPad. */
export function InstallPage() {
  const navigate = useNavigate();
  const setPreferences = useSession((s) => s.setPreferences);

  function next() {
    setPreferences({ installDismissed: true });
    void navigate("/commencer");
  }

  return (
    <main id="main" className="screen bg-soft">
      <div className="content narrow">
        <div className="mt-24">
          <span className="chip soft">Sur iPhone et iPad</span>
          <h1 className="t-h1 mt-16">Installe MusiKids sur ton écran d'accueil</h1>
          <p className="t-body muted mt-8">Tu la retrouveras comme une vraie application. Demande à un adulte de t'aider.</p>
        </div>
        <ol className="col gap-12 mt-24" style={{ listStyle: "none" }}>
          {STEPS.map((s) => (
            <li key={s.n} className="card row gap-16">
              <span className={`avatar ${s.bg}`} aria-hidden="true">
                {s.n}
              </span>
              <span className="grow t-body">
                {s.text[0]}
                <b>{s.text[1]}</b>
                {s.text[2]}
              </span>
              <span className="icon-btn" style={{ background: s.iconBg, color: s.iconColor }} aria-hidden="true">
                <Icon name={s.icon} />
              </span>
            </li>
          ))}
        </ol>
        <p className="t-cap muted mt-16">
          Crée ton compte ou connecte-toi <b>après</b> avoir ouvert l'application depuis l'écran d'accueil.
        </p>
        <div className="actions stretch">
          <Button block onClick={next}>
            J'ai installé l'application
          </Button>
          <Button variant="ghost" onClick={next}>
            Continuer dans le navigateur
          </Button>
        </div>
      </div>
    </main>
  );
}
