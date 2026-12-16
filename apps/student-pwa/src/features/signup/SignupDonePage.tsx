import { useSession } from "../../services/session/sessionStore";
import { ButtonLink } from "../../ui/components/Button";
import { Mascot } from "../../ui/components/Icon";
import { QrCode } from "../../ui/components/QrCode";

/** 2.8 Compte créé : le code élève sert au professeur pour ajouter l'enfant. */
export default function SignupDonePage() {
  const profile = useSession((s) => s.profile);
  if (!profile) return null;

  return (
    <main id="main" className="screen bg-mint-top">
      <div className="content narrow">
        <div className="center mt-24">
          <Mascot size={116} />
        </div>
        <h1 className="t-display center mt-16">Bienvenue {profile.firstName} !</h1>
        <p className="t-body muted center mt-8">Ton compte est prêt.</p>
        <div className="card center mt-24" style={{ padding: 20 }}>
          <div className="t-cap muted">Ton code élève</div>
          <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: "0.16em", color: "var(--teal-700)", marginTop: 4 }}>{profile.code}</div>
          <div className="row gap-16 mt-16" style={{ justifyContent: "center" }}>
            <div style={{ padding: 8, borderRadius: 14, background: "var(--mint-100)", flex: "none" }}>
              <QrCode value={profile.code} size={84} label={`QR code du code élève ${profile.code}`} />
            </div>
            <p className="t-cap" style={{ textAlign: "left", maxWidth: 170 }}>
              Montre-le à ton professeur : c'est lui qui t'ajoute à sa classe.
            </p>
          </div>
        </div>
        {profile.accountStatus === "pending_parent" && (
          <p className="t-cap muted center mt-16">Ton parent doit encore cliquer sur le lien reçu par e-mail pour valider ton compte.</p>
        )}
        <div className="actions stretch">
          <ButtonLink to="/accueil" block>
            Commencer
          </ButtonLink>
          <p className="t-cap muted center">Ton parent a reçu ce code par e-mail.</p>
        </div>
      </div>
    </main>
  );
}
