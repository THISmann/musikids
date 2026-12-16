import { useNavigate } from "react-router";
import { BottomSheet } from "../../ui/components/BottomSheet";
import { Button } from "../../ui/components/Button";
import { Icon } from "../../ui/components/Icon";

/** 1.5 Classe verrouillée : panneau ouvert depuis l'onglet Classes sans compte. */
export function LockedClassSheet({
  open,
  onClose,
  onLogin,
  onSignup,
  title = "Ta classe t'attend !",
  text = "Connecte-toi pour voir ta classe, tes devoirs et les quiz en direct.",
  classNotice = true,
}: {
  open: boolean;
  onClose: () => void;
  onLogin: () => void;
  onSignup: () => void;
  title?: string;
  text?: string;
  classNotice?: boolean;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="locked-title">
      <div className="arch a-mint mx-auto mt-24" style={{ width: 96, height: 120, display: "grid", placeItems: "center", color: "var(--teal-700)" }}>
        <Icon name={classNotice ? "users" : "lock"} style={{ width: 48, height: 48 }} />
      </div>
      <h2 id="locked-title" className="t-h1 center mt-16">
        {title}
      </h2>
      <p className="t-body muted center mt-8">{text}</p>
      {classNotice && (
        <div className="notice amber mt-16">
          <Icon name="users" size="sm" />
          <span>C'est ton professeur qui t'ajoute à sa classe, grâce à ton code élève.</span>
        </div>
      )}
      <div className="col gap-8 mt-24">
        <Button block onClick={onLogin}>
          Me connecter
        </Button>
        <Button block variant="soft" onClick={onSignup}>
          Créer mon compte
        </Button>
      </div>
    </BottomSheet>
  );
}

/** Panneau « contenu réservé aux comptes » du mode découverte. */
export function AccountRequiredSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <LockedClassSheet
      open={open}
      onClose={onClose}
      onLogin={() => void navigate("/connexion")}
      onSignup={() => void navigate("/inscription/1")}
      title="Crée ton compte pour continuer"
      text="Ce contenu est réservé aux élèves inscrits. C'est gratuit, et tu gardes tes étoiles."
      classNotice={false}
    />
  );
}
