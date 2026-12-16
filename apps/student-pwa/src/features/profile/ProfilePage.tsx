import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { AVATARS, type Avatar } from "../../services/api/contracts";
import { useContent } from "../../services/content/contentStore";
import { usePractice } from "../../services/progress/practice";
import { useProgress } from "../../services/progress/progressStore";
import { useSession } from "../../services/session/sessionStore";
import { useOutbox } from "../../services/storage/outbox";
import { Button, ButtonLink } from "../../ui/components/Button";
import { Segmented } from "../../ui/components/controls";
import { Icon } from "../../ui/components/Icon";
import { IMAGE_STYLE } from "../../ui/components/imageStyles";
import { AvatarBadge } from "../../ui/components/pickers";
import { StudentCodeCard } from "./StudentCodeCard";

const NAMING_OPTIONS = [
  { value: "latin", label: "Do Ré Mi" },
  { value: "letters", label: "C D E" },
] as const;

/** Profil : code élève, avatar, nom des notes, son, compte. */
export default function ProfilePage() {
  const navigate = useNavigate();
  const status = useSession((s) => s.status);
  const profile = useSession((s) => s.profile);
  const preferences = useSession((s) => s.preferences);
  const updateSettings = useSession((s) => s.updateSettings);
  const setPreferences = useSession((s) => s.setPreferences);
  const logout = useSession((s) => s.logout);
  const leaveGuest = useSession((s) => s.leaveGuest);
  const pending = useOutbox((s) => s.pending);
  const [error, setError] = useState<string | null>(null);
  const guest = status === "guest";

  async function save(patch: { avatar?: Avatar; naming?: "latin" | "letters" }) {
    setError(null);
    try {
      await updateSettings(patch);
    } catch {
      setError("Le changement n'a pas pu être enregistré. Vérifie ta connexion.");
    }
  }

  async function signOut() {
    if (guest) leaveGuest();
    else await logout();
    useProgress.getState().reset();
    usePractice.getState().reset();
    useContent.getState().reset();
    void navigate("/", { replace: true });
  }

  const naming = profile?.naming ?? preferences.naming;
  const latency = preferences.latencyMs[preferences.audioOutput];

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <div className="row gap-12">
            {profile ? <AvatarBadge avatar={profile.avatar} size="lg" /> : <span className="avatar lg a-grey" aria-hidden="true">?</span>}
            <div>
              <div className="t-cap muted">{guest ? "Mode découverte" : "Mon profil"}</div>
              <h1 className="t-h1">{profile?.firstName ?? "Invité"}</h1>
            </div>
          </div>
        </header>

        {profile?.accountStatus === "pending_parent" && (
          <div className="notice amber mt-16" role="status">
            <Icon name="clock" size="sm" />
            <span>Ton compte attend la validation de ton parent (un e-mail lui a été envoyé).</span>
          </div>
        )}
        {pending > 0 && (
          <div className="notice amber mt-16" role="status">
            <Icon name="clock" size="sm" />
            <span>
              {pending} devoir{pending > 1 ? "s" : ""} en attente d'envoi.
            </span>
          </div>
        )}
        {error && (
          <div className="notice error mt-16" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="two-cols mt-16">
          <div className="col gap-16">
            {profile ? (
              <StudentCodeCard code={profile.code} />
            ) : (
              <div className="tile a-teal" style={{ padding: 16 }}>
                <div className="t-label">Crée ton compte pour garder tes étoiles</div>
                <div className="row gap-8 mt-12 wrap">
                  <ButtonLink to="/inscription/1" variant="pill">
                    Créer mon compte
                  </ButtonLink>
                  <ButtonLink to="/connexion" variant="ghost" style={{ color: "#fff" }}>
                    Me connecter
                  </ButtonLink>
                </div>
              </div>
            )}

            {profile && (
              <section aria-labelledby="avatar-title" className="card">
                <h2 id="avatar-title" className="t-h2">
                  Mon image
                </h2>
                <div className="grid-4 mt-12" role="radiogroup" aria-label="Choisir mon image">
                  {AVATARS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      role="radio"
                      aria-checked={profile.avatar === a}
                      aria-label={IMAGE_STYLE[a].label}
                      className="avatar-choice"
                      onClick={() => void save({ avatar: a })}
                    >
                      <AvatarBadge avatar={a} />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          <div className="col gap-16">
            <section aria-labelledby="notes-title" className="card">
              <h2 id="notes-title" className="t-h2">
                Le nom des notes
              </h2>
              <Segmented
                label="Le nom des notes"
                className="mt-12"
                value={naming}
                options={NAMING_OPTIONS}
                onChange={(value) => {
                  if (profile) void save({ naming: value });
                  else setPreferences({ naming: value });
                }}
              />
            </section>

            <section aria-labelledby="sound-title" className="card">
              <h2 id="sound-title" className="t-h2">
                Le son
              </h2>
              <p className="t-cap muted mt-4">
                {latency !== null
                  ? `Réglé pour ${preferences.audioOutput === "headphones" ? "le casque" : "le haut-parleur"} (${latency} ms).`
                  : "Pas encore réglé : fais-le avant les exercices de rythme."}
              </p>
              <ButtonLink to="/calibration" variant="soft" block className="mt-12" icon="speaker">
                {latency !== null ? "Régler à nouveau" : "Régler le son"}
              </ButtonLink>
            </section>

            <section className="card">
              <Link to="/parent" className="list-row">
                <span className="avatar a-lilac" style={{ color: "var(--violet-500)" }} aria-hidden="true">
                  <Icon name="lock" />
                </span>
                <span className="meta">
                  <b>Espace parent</b>
                  <span>Informations et données du compte</span>
                </span>
                <Icon name="chev" />
              </Link>
            </section>

            <Button variant="outline" block onClick={() => void signOut()}>
              {guest ? "Quitter le mode découverte" : "Me déconnecter"}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
