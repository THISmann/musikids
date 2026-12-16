import { useState, type SyntheticEvent } from "react";
import { NewPasswordSchema, PASSWORD_MIN, type StaffUser, type TwoFactorSetup } from "../../services/api/contracts/auth";
import { totp } from "@musikids/security/totp";
import { api, errorMessage, isApiError } from "../../services/api";
import { useSession } from "../../services/session/sessionStore";
import { callApi } from "../../services/useApi";
import { AsyncButton, toast } from "../../ui/components/feedback";
import { TextField } from "../../ui/components/fields";
import { Modal } from "../../ui/components/Modal";
import { Card, Note, SwitchRow, Tag } from "../../ui/components/primitives";
import { QrCode } from "../../ui/components/QrCode";
import { OtpInput } from "../auth/OtpInput";
import { Page } from "../../ui/layout/StaffShell";

/** Paramètres du compte : profil, mot de passe, double authentification, notifications. */
export default function SettingsPage() {
  const user = useSession((s) => s.user);
  if (!user) return null;
  return (
    <Page title="Mon compte et sécurité" crumb={user.role === "teacher" ? "Paramètres" : "Back-office"}>
      <div className="grid2">
        <div className="col gap-16">
          <ProfileCard user={user} />
          {user.role === "teacher" && <NotificationsCard user={user} />}
        </div>
        <div className="col gap-16">
          <PasswordCard />
          <TwoFactorCard user={user} />
        </div>
      </div>
    </Page>
  );
}

function ProfileCard({ user }: { user: StaffUser }) {
  const setUser = useSession((s) => s.setUser);
  const [displayName, setDisplayName] = useState(user.displayName);
  const [school, setSchool] = useState(user.school);
  const dirty = displayName !== user.displayName || school !== user.school;
  return (
    <Card title="Profil" subtitle="Le nom affiché est celui que voient vos élèves.">
      <div className="col gap-12">
        <TextField label="Nom affiché" value={displayName} onChange={setDisplayName} maxLength={80} />
        <TextField label={user.role === "teacher" ? "Établissement" : "Équipe"} value={school} onChange={setSchool} maxLength={120} />
        <TextField label="Adresse e-mail" value={user.email} onChange={() => undefined} readOnly hint="Pour la modifier, contactez l'administrateur." />
        <div className="row end">
          <AsyncButton
            className="wbtn pri"
            disabled={!dirty}
            onClick={async () => {
              const updated = await callApi("me.update", { displayName, school });
              setUser(updated);
              toast.success("Profil enregistré");
            }}
          >
            Enregistrer
          </AsyncButton>
        </div>
      </div>
    </Card>
  );
}

function NotificationsCard({ user }: { user: StaffUser }) {
  const setUser = useSession((s) => s.setUser);
  const toggle = async (key: keyof StaffUser["notifications"], value: boolean) => {
    try {
      setUser(await callApi("me.update", { notifications: { [key]: value } }));
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Card title="Notifications par e-mail">
      <div className="col gap-12">
        <SwitchRow checked={user.notifications.newSubmission} onChange={(v) => void toggle("newSubmission", v)} hint="Enregistrements et photos à corriger">
          Nouveau devoir rendu
        </SwitchRow>
        <div className="sep" />
        <SwitchRow checked={user.notifications.inactiveStudents} onChange={(v) => void toggle("inactiveStudents", v)} hint="Après 7 jours sans activité">
          Élèves inactifs
        </SwitchRow>
        <div className="sep" />
        <SwitchRow checked={user.notifications.weeklyDigest} onChange={(v) => void toggle("weeklyDigest", v)} hint="Chaque lundi matin">
          Résumé de la semaine
        </SwitchRow>
      </div>
    </Card>
  );
}

function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = next ? NewPasswordSchema.safeParse(next) : null;
  const nextError = check && !check.success ? (check.error.issues[0]?.message ?? null) : null;

  async function submit(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    if (nextError || !check?.success) return;
    if (next !== confirm) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    try {
      await callApi("me.password", { current, next });
      setCurrent("");
      setNext("");
      setConfirm("");
      toast.success("Mot de passe modifié. Vos autres sessions ont été fermées.");
    } catch (err) {
      setError(isApiError(err, "invalid_credentials") ? "Mot de passe actuel incorrect." : errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Mot de passe">
      <form className="col gap-12" onSubmit={(e) => void submit(e)} noValidate>
        {error && (
          <div className="note pink" role="alert">
            <span>{error}</span>
          </div>
        )}
        <input type="text" autoComplete="username" hidden readOnly value={useSession.getState().user?.email ?? ""} />
        <TextField label="Mot de passe actuel" type="password" value={current} onChange={setCurrent} autoComplete="current-password" maxLength={200} />
        <TextField
          label="Nouveau mot de passe"
          type="password"
          value={next}
          onChange={setNext}
          autoComplete="new-password"
          maxLength={200}
          error={nextError}
          hint={`Au moins ${String(PASSWORD_MIN)} caractères, lettres et chiffres ou symboles. Une phrase de passe est idéale.`}
        />
        <TextField label="Confirmer" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" maxLength={200} />
        <div className="row end">
          <button type="submit" className="wbtn pri" disabled={busy || !current || !check?.success || !confirm}>
            Changer le mot de passe
          </button>
        </div>
      </form>
    </Card>
  );
}

function TwoFactorCard({ user }: { user: StaffUser }) {
  const setUser = useSession((s) => s.setUser);
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [disabling, setDisabling] = useState(false);

  return (
    <Card
      title="Double authentification"
      actions={user.twoFactorEnabled ? <Tag tone="ok" icon="shield">Activée</Tag> : <Tag tone="grey">Désactivée</Tag>}
    >
      <div className="col gap-12">
        <p className="t13 muted">
          À chaque connexion, un code à 6 chiffres est demandé en plus du mot de passe. Il est fourni par une application d'authentification (Google
          Authenticator, Microsoft Authenticator, Aegis…).
        </p>
        {user.twoFactorRequired ? (
          <Note tone="mint" icon="shield">
            Obligatoire pour les administrateurs : elle ne peut pas être désactivée.
          </Note>
        ) : user.twoFactorEnabled ? (
          <div className="row end">
            <button type="button" className="wbtn danger" onClick={() => setDisabling(true)}>
              Désactiver
            </button>
          </div>
        ) : (
          <div className="row end">
            <AsyncButton className="wbtn pri" onClick={async () => setSetup(await callApi("me.twoFactor.setup", {}))}>
              Activer la double authentification
            </AsyncButton>
          </div>
        )}
      </div>
      {setup && (
        <EnableModal
          setup={setup}
          onClose={() => setSetup(null)}
          onDone={(u) => {
            setUser(u);
            setSetup(null);
            toast.success("Double authentification activée");
          }}
        />
      )}
      {disabling && (
        <DisableModal
          onClose={() => setDisabling(false)}
          onDone={(u) => {
            setUser(u);
            setDisabling(false);
            toast.success("Double authentification désactivée");
          }}
        />
      )}
    </Card>
  );
}

function EnableModal({ setup, onClose, onDone }: { setup: TwoFactorSetup; onClose: () => void; onDone: (user: StaffUser) => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (value: string) => {
    if (busy || value.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await callApi("me.twoFactor.enable", { code: value }));
    } catch {
      setCode("");
      setError("Code incorrect : vérifiez l'heure de votre téléphone et réessayez.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Activer la double authentification" onClose={onClose} width={520}>
      <ol className="col gap-12 t13">
        <li>1. Scannez ce QR code avec votre application d'authentification.</li>
        <li className="row center-v gap-16 wrap" style={{ justifyContent: "center" }}>
          <QrCode value={setup.uri} size={168} label="QR code de configuration de la double authentification" />
        </li>
        <li className="col gap-4">
          <span className="t12 muted">Ou saisissez la clé à la main :</span>
          <code className="mono t12" style={{ wordBreak: "break-all", background: "var(--ink-100)", padding: "6px 10px", borderRadius: 8 }}>
            {setup.secret.replace(/(.{4})/g, "$1 ").trim()}
          </code>
        </li>
        <li>2. Saisissez le code affiché par l'application.</li>
      </ol>
      {error && (
        <div className="note pink" role="alert">
          <span>{error}</span>
        </div>
      )}
      <OtpInput value={code} onChange={setCode} onComplete={(v) => void submit(v)} disabled={busy} label="Code de vérification" />
      {api.demo && (
        <button type="button" className="link" style={{ alignSelf: "center" }} onClick={() => void totp(setup.secret).then((c) => submit(c))}>
          Démonstration : générer le code comme le ferait l'application
        </button>
      )}
      <Note icon="info">Conservez la clé dans un endroit sûr : elle permet de reconfigurer un nouveau téléphone.</Note>
    </Modal>
  );
}

function DisableModal({ onClose, onDone }: { onClose: () => void; onDone: (user: StaffUser) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      title="Désactiver la double authentification ?"
      subtitle="Votre compte ne sera plus protégé que par le mot de passe."
      onClose={onClose}
      width={460}
      footer={
        <>
          <button type="button" className="wbtn" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton
            className="wbtn danger fill"
            disabled={!password}
            onClick={async () => {
              setError(null);
              try {
                onDone(await callApi("me.twoFactor.disable", { password }));
              } catch {
                setError("Mot de passe incorrect.");
              }
            }}
          >
            Désactiver
          </AsyncButton>
        </>
      }
    >
      {error && (
        <div className="note pink" role="alert">
          <span>{error}</span>
        </div>
      )}
      <TextField label="Confirmez avec votre mot de passe" type="password" value={password} onChange={setPassword} autoComplete="current-password" maxLength={200} />
    </Modal>
  );
}
