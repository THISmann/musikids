import { useNavigate } from "react-router";
import { isIos, isStandalone } from "../../app/pwa/platform";
import { audio } from "../../services/audio/AudioEngine";
import { useSession } from "../../services/session/sessionStore";
import { Button } from "../../ui/components/Button";
import { Illustration } from "../../ui/components/Icon";

/** 1.1 Bienvenue. Le bouton débloque aussi le son (geste requis par iOS). */
export function WelcomePage() {
  const navigate = useNavigate();
  const installDismissed = useSession((s) => s.preferences.installDismissed);

  async function start() {
    await audio.unlock();
    const needsInstall = isIos() && !isStandalone() && !installDismissed;
    void navigate(needsInstall ? "/installer" : "/commencer");
  }

  return (
    <main id="main" className="screen bg-soft">
      <div className="content hero">
        <div className="hero-art">
          <div className="arch a-mint welcome-arch">
            <Illustration name="ill-guitar" width="74%" height="106%" className="ill welcome-guitar" />
          </div>
        </div>
        <div className="hero-text center">
          <h1 className="t-display">
            Explore le monde
            <br />
            de la musique
          </h1>
          <p className="t-body muted mt-12">Solfège, instruments et jeux d'écoute pour apprendre en t'amusant.</p>
          <div className="mt-24 actions-inline">
            <Button variant="outline" onClick={() => void start()}>
              C'est parti !
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
