import { Link, useNavigate } from "react-router";
import { useSession } from "../../services/session/sessionStore";
import { ButtonLink } from "../../ui/components/Button";
import { Icon, Mascot, type IconName } from "../../ui/components/Icon";

interface Choice {
  title: string;
  caption: string;
  icon: IconName;
  iconColor: string;
  tileClass: string;
  iconBg: string;
}

function ChoiceTile({ choice }: { choice: Choice }) {
  return (
    <>
      <span className="icon-btn lg" style={{ background: choice.iconBg, color: choice.iconColor }} aria-hidden="true">
        <Icon name={choice.icon} size="lg" />
      </span>
      <span className="grow">
        <span className="t-h2" style={{ display: "block" }}>
          {choice.title}
        </span>
        <span className="t-cap muted">{choice.caption}</span>
      </span>
      <Icon name="chev" />
    </>
  );
}

/** 1.3 Comment commencer ? Créer un compte, se connecter ou essayer sans compte. */
export function StartChoicePage() {
  const navigate = useNavigate();
  const enterGuest = useSession((s) => s.enterGuest);

  const create: Choice = { title: "Créer mon compte", caption: "Garde tes étoiles et retrouve ta classe", icon: "star", iconColor: "var(--teal-700)", tileClass: "a-mint", iconBg: "#fff" };
  const login: Choice = { title: "J'ai déjà un compte", caption: "Avec mon code élève", icon: "lock", iconColor: "var(--wood-500)", tileClass: "a-peach", iconBg: "#fff" };
  const guest: Choice = { title: "Essayer sans compte", caption: "Solfège et exercices gratuits", icon: "headphones", iconColor: "var(--teal-600)", tileClass: "", iconBg: "var(--mint-100)" };

  return (
    <main id="main" className="screen bg-soft">
      <div className="content narrow">
        <div className="center mt-24">
          <Mascot size={108} />
        </div>
        <h1 className="t-h1 center mt-12">
          Bonjour !
          <br />
          Comment veux-tu commencer ?
        </h1>
        <div className="col gap-12 mt-24">
          <Link to="/inscription/1" className={`tile row gap-16 ${create.tileClass}`} style={{ padding: "16px 18px", textDecoration: "none" }}>
            <ChoiceTile choice={create} />
          </Link>
          <Link to="/connexion" className={`tile row gap-16 ${login.tileClass}`} style={{ padding: "16px 18px", textDecoration: "none" }}>
            <ChoiceTile choice={login} />
          </Link>
          <button
            type="button"
            className="tile row gap-16"
            style={{ padding: "14px 18px", background: "#fff", border: "1.5px dashed var(--teal-500)", textAlign: "left" }}
            onClick={() => {
              enterGuest();
              void navigate("/accueil");
            }}
          >
            <ChoiceTile choice={guest} />
          </button>
        </div>
        <div className="actions">
          <ButtonLink to="/parent" variant="ghost">
            Je suis un parent
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
