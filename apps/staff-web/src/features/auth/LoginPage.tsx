import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { safeReturnPath } from "../../app/guards";
import { api, isApiError } from "../../services/api";
import { useSession } from "../../services/session/sessionStore";
import { Checkbox, TextField } from "../../ui/components/fields";
import { Icon, Illustration } from "../../ui/components/Icon";
import { Note } from "../../ui/components/primitives";
import { OtpInput } from "./OtpInput";

type Step = { kind: "credentials" } | { kind: "2fa"; challengeId: string; expiresAt: number } | { kind: "forgot" };

function loginError(error: unknown): string {
  if (isApiError(error, "invalid_credentials")) {
    const left = error.remainingAttempts;
    return left !== undefined && left <= 2
      ? `E-mail ou mot de passe incorrect. Encore ${String(left)} essai${left > 1 ? "s" : ""} avant un blocage de 15 minutes.`
      : "E-mail ou mot de passe incorrect.";
  }
  if (isApiError(error, "locked")) {
    const minutes = Math.max(1, Math.ceil((error.retryAfterMs ?? 900_000) / 60_000));
    return `Trop d'essais. Par sécurité, la connexion est bloquée pendant ${String(minutes)} min.`;
  }
  if (isApiError(error, "forbidden")) return error.message;
  if (isApiError(error, "network")) return "Pas de connexion au serveur. Vérifiez votre réseau.";
  return "La connexion a échoué. Réessayez dans un instant.";
}

/** 7.1 Connexion des adultes : e-mail + mot de passe, puis code TOTP si la double authentification est active. */
export function LoginPage() {
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const reason = useSession((s) => s.reason);
  const login = useSession((s) => s.login);
  const verify = useSession((s) => s.verifyTwoFactor);
  const location = useLocation();
  const navigate = useNavigate();
  const from = (location.state as { from?: unknown } | null)?.from;

  const [step, setStep] = useState<Step>({ kind: "credentials" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  if (status === "authenticated" && user) {
    return <Navigate to={safeReturnPath(from, user.role)} replace />;
  }

  async function submitCredentials(e: SyntheticEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!email.trim() || !password) {
      setError("Saisissez votre adresse e-mail et votre mot de passe.");
      return;
    }
    setBusy(true);
    try {
      const challenge = await login({ email: email.trim(), password, remember });
      setPassword("");
      if (challenge) {
        setCode("");
        setStep({ kind: "2fa", ...challenge });
      } else {
        goHome();
      }
    } catch (err) {
      setError(loginError(err));
      setPassword("");
      passwordRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  function goHome() {
    const u = useSession.getState().user;
    if (u) void navigate(safeReturnPath(from, u.role), { replace: true });
  }

  async function submitCode(value = code) {
    if (step.kind !== "2fa" || busy || value.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      await verify(step.challengeId, value);
      goHome();
    } catch (err) {
      setCode("");
      if (isApiError(err, "invalid_code")) {
        const left = err.remainingAttempts ?? 0;
        setError(`Code incorrect. Encore ${String(left)} essai${left > 1 ? "s" : ""}.`);
      } else {
        setStep({ kind: "credentials" });
        setError(isApiError(err, "locked") ? "Trop de codes incorrects : reconnectez-vous." : "Le code a expiré : reconnectez-vous.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(e: SyntheticEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.requestPasswordReset(email);
      setResetSent(true);
    } catch (err) {
      setError(isApiError(err, "validation") ? "Adresse e-mail invalide." : loginError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-art" aria-hidden="true">
        <div className="logo">MusiKids</div>
        <h2>
          L'espace
          <br />
          des professeurs
        </h2>
        <p>
          Vos classes, les devoirs, les quiz en direct et la progression de chaque élève. Le contenu pédagogique est préparé par l'équipe MusiKids : vous
          choisissez ce que vous donnez.
        </p>
        <div className="arches">
          <div className="arch a-mint" style={{ height: 190 }}>
            <Illustration name="ill-guitar" width={68} height={150} style={{ color: "var(--teal-700)" }} />
          </div>
          <div className="arch a-peach" style={{ height: 240 }}>
            <Illustration name="mascot" width={96} height={120} style={{ color: "var(--teal-700)" }} />
          </div>
          <div className="arch a-pink" style={{ height: 170 }}>
            <Illustration name="ill-clarinet" width={30} height={150} style={{ color: "var(--teal-700)" }} />
          </div>
          <div className="arch a-sand" style={{ height: 210 }}>
            <Illustration name="ill-conga" width={70} height={96} style={{ color: "var(--wood-500)" }} />
          </div>
        </div>
      </div>

      <main id="main" className="auth-form">
        <div className="box">
          {step.kind === "credentials" && (
            <form className="col gap-16" onSubmit={(e) => void submitCredentials(e)} noValidate>
              <h1 className="t-display" style={{ fontSize: 30 }}>
                Bon retour !
              </h1>
              <p className="t13 muted">Connectez-vous avec votre adresse professionnelle.</p>
              {reason === "idle" && !error && <Note icon="clock">Vous avez été déconnecté après 30 minutes d'inactivité.</Note>}
              {reason === "expired" && !error && <Note icon="clock">Votre session a expiré. Reconnectez-vous.</Note>}
              {error && (
                <div className="note pink" role="alert">
                  <Icon name="alert" size={16} />
                  <span>{error}</span>
                </div>
              )}
              <TextField label="Adresse e-mail" type="email" icon="mail" value={email} onChange={setEmail} autoComplete="username" inputMode="email" maxLength={254} required />
              <TextField
                label="Mot de passe"
                type={showPassword ? "text" : "password"}
                icon="lock"
                value={password}
                onChange={setPassword}
                autoComplete="current-password"
                maxLength={200}
                required
                ref={passwordRef}
                trailing={
                  <button type="button" className="ibtn" style={{ width: 26, height: 26 }} onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={showPassword}>
                    <Icon name="eye" size={16} />
                  </button>
                }
              />
              <div className="row between t12 wrap gap-8">
                <Checkbox checked={remember} onChange={setRemember}>
                  Rester connecté
                </Checkbox>
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setError(null);
                    setResetSent(false);
                    setStep({ kind: "forgot" });
                  }}
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <button type="submit" className="wbtn pri lg" disabled={busy} aria-busy={busy}>
                {busy && <span className="spinner" aria-hidden="true" style={{ width: 16, height: 16 }} />}
                Se connecter
              </button>
              <Note tone="mint" icon="shield">
                Double authentification par code à 6 chiffres (application TOTP) : <b>facultative</b> pour les professeurs, <b>obligatoire</b> pour les
                administrateurs.
              </Note>
              <DemoAccounts
                onPick={(account) => {
                  setEmail(account.email);
                  setPassword(account.password);
                  setError(null);
                }}
              />
            </form>
          )}

          {step.kind === "2fa" && (
            <TwoFactorStep
              expiresAt={step.expiresAt}
              email={email}
              code={code}
              setCode={setCode}
              busy={busy}
              error={error}
              onSubmit={(value) => void submitCode(value)}
              onCancel={() => {
                setStep({ kind: "credentials" });
                setError(null);
              }}
            />
          )}

          {step.kind === "forgot" && (
            <form className="col gap-16" onSubmit={(e) => void submitReset(e)} noValidate>
              <h1 className="t-display" style={{ fontSize: 30 }}>
                Mot de passe oublié
              </h1>
              {resetSent ? (
                <Note tone="mint" icon="mail">
                  Si un compte existe pour cette adresse, un lien de réinitialisation valable 30 minutes vient d'être envoyé.
                </Note>
              ) : (
                <>
                  <p className="t13 muted">Saisissez votre adresse professionnelle : vous recevrez un lien pour choisir un nouveau mot de passe.</p>
                  {error && (
                    <div className="note pink" role="alert">
                      <Icon name="alert" size={16} />
                      <span>{error}</span>
                    </div>
                  )}
                  <TextField label="Adresse e-mail" type="email" icon="mail" value={email} onChange={setEmail} autoComplete="username" maxLength={254} />
                  <button type="submit" className="wbtn pri lg" disabled={busy}>
                    Envoyer le lien
                  </button>
                </>
              )}
              <button type="button" className="wbtn ghost" onClick={() => setStep({ kind: "credentials" })}>
                <Icon name="back" size={16} />
                Retour à la connexion
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

function TwoFactorStep({
  expiresAt,
  email,
  code,
  setCode,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  expiresAt: number;
  email: string;
  code: string;
  setCode: (value: string) => void;
  busy: boolean;
  error: string | null;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((expiresAt - now) / 1000));

  return (
    <form
      className="col gap-16"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(code);
      }}
    >
      <span className="arch a-mint" style={{ width: 56, height: 64, display: "grid", placeItems: "center", borderRadius: "999px 999px 14px 14px" }}>
        <Icon name="shield" style={{ color: "var(--teal-700)" }} />
      </span>
      <h1 className="t-display" style={{ fontSize: 28 }}>
        Double authentification
      </h1>
      <p className="t13 muted">Saisissez le code à 6 chiffres affiché par votre application d'authentification.</p>
      {error && (
        <div className="note pink" role="alert">
          <Icon name="alert" size={16} />
          <span>{error}</span>
        </div>
      )}
      <OtpInput
        value={code}
        onChange={setCode}
        onComplete={onSubmit}
        disabled={busy || left === 0}
        label="Code de double authentification"
      />
      <div className="row between t12 muted">
        <span className="row gap-4">
          <Icon name="clock" size={14} />
          {left > 0 ? `Valable encore ${String(Math.floor(left / 60))} min ${String(left % 60).padStart(2, "0")} s` : "Code expiré : recommencez"}
        </span>
        {busy && <span className="spinner" aria-hidden="true" style={{ width: 14, height: 14 }} />}
      </div>
      <button type="submit" className="wbtn pri lg" disabled={busy || code.length !== 6 || left === 0}>
        Valider
      </button>
      <button type="button" className="wbtn ghost" onClick={onCancel}>
        <Icon name="back" size={16} />
        Utiliser un autre compte
      </button>
      <DemoCode email={email} onCode={(c) => setCode(c)} />
    </form>
  );
}

/** Aide de démonstration : visible uniquement avec le serveur simulé. */
function DemoAccounts({ onPick }: { onPick: (account: { email: string; password: string }) => void }) {
  const demo = api.demo;
  if (!demo) return null;
  return (
    <details className="wcard tight" style={{ background: "var(--sand-200)", borderColor: "var(--sand-200)" }}>
      <summary className="t12 fw5" style={{ cursor: "pointer" }}>
        Mode démonstration : comptes de test
      </summary>
      <div className="col gap-8 mt-8">
        {demo.accounts.map((a) => (
          <button key={a.email} type="button" className="wbtn sm" style={{ justifyContent: "space-between" }} onClick={() => onPick(a)}>
            <span>{a.label}</span>
            {a.twoFactor && <span className="tag info">2FA</span>}
          </button>
        ))}
        <span className="t11 muted">Serveur simulé dans le navigateur : aucune donnée réelle, mots de passe hachés localement.</span>
      </div>
    </details>
  );
}

function DemoCode({ email, onCode }: { email: string; onCode: (code: string) => void }) {
  const demo = api.demo;
  if (!demo) return null;
  return (
    <button
      type="button"
      className="link center"
      style={{ alignSelf: "center" }}
      onClick={() =>
        void demo.currentCode(email).then((c) => {
          if (c) onCode(c);
        })
      }
    >
      Démonstration : remplir avec le code de l'application d'authentification
    </button>
  );
}