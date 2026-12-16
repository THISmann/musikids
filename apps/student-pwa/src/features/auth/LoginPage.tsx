import { useCallback, useEffect, useId, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { api, isApiError } from "../../services/api";
import { SECRET_IMAGES, SECRET_LENGTH, type SecretImage } from "../../services/api/contracts";
import { useContent } from "../../services/content/contentStore";
import { usePractice } from "../../services/progress/practice";
import { useProgress } from "../../services/progress/progressStore";
import { useSession } from "../../services/session/sessionStore";
import { BottomSheet } from "../../ui/components/BottomSheet";
import { Button, IconButton } from "../../ui/components/Button";
import { Icon } from "../../ui/components/Icon";
import { SecretGrid, SecretProgress } from "../../ui/components/pickers";
import { TopBar } from "../../ui/components/TopBar";
import { QrScanner } from "./QrScanner";
import { qrScanSupported } from "./qrSupport";
import { formatStudentCode, isStudentCode } from "./studentCode";

type Lookup = { state: "idle" } | { state: "searching" } | { state: "found"; firstName: string } | { state: "unknown" } | { state: "error" };

/** 1.6 Connexion : code élève + 3 images secrètes, 5 essais puis 5 min de blocage. */
export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useSession((s) => s.login);
  const codeId = useId();
  const hintId = useId();

  const [code, setCode] = useState("");
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
  const [selected, setSelected] = useState<SecretImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const locked = lockedUntil !== null && lockedUntil > now;

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const changeCode = useCallback((value: string) => {
    setCode(value);
    setSelected([]);
    setError(null);
    setLookup(isStudentCode(value) ? { state: "searching" } : { state: "idle" });
  }, []);

  useEffect(() => {
    if (!isStudentCode(code)) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api
        .lookupStudent(code)
        .then((r) => !cancelled && setLookup(r ? { state: "found", firstName: r.firstName } : { state: "unknown" }))
        .catch(() => !cancelled && setLookup({ state: "error" }));
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code]);

  const submit = useCallback(
    async (images: SecretImage[]) => {
      setSubmitting(true);
      try {
        await login({ code, images });
        useContent.getState().reset();
        usePractice.getState().reset();
        await useProgress.getState().load();
        const from = (location.state as { from?: string } | null)?.from;
        void navigate(from && from.startsWith("/") && !from.startsWith("//") ? from : "/accueil", { replace: true });
      } catch (e) {
        setSelected([]);
        if (isApiError(e, "locked")) {
          setLockedUntil(Date.now() + (e.retryAfterMs ?? 300_000));
          setNow(Date.now());
          setError(null);
        } else if (isApiError(e, "invalid_credentials")) {
          const left = e.remainingAttempts ?? 0;
          setError(`Ce ne sont pas les bonnes images. Encore ${left} essai${left > 1 ? "s" : ""}.`);
        } else {
          setError("Impossible de se connecter. Vérifie ta connexion Internet.");
        }
      } finally {
        setSubmitting(false);
      }
    },
    [code, login, location.state, navigate],
  );

  function pick(image: SecretImage) {
    if (submitting || locked) return;
    setError(null);
    const next = selected.includes(image) ? selected.filter((i) => i !== image) : [...selected, image].slice(0, SECRET_LENGTH);
    setSelected(next);
    if (next.length === SECRET_LENGTH) void submit(next);
  }

  const onScanned = useCallback(
    (scanned: string) => {
      setScanOpen(false);
      changeCode(scanned);
    },
    [changeCode],
  );

  const minutes = locked ? Math.ceil((lockedUntil - now) / 60_000) : 0;

  return (
    <main id="main" className="screen bg-soft">
      <div className="content narrow">
        <TopBar fallback="/commencer" />
        <h1 className="t-h1 mt-8">Content de te revoir !</h1>

        <label className="field-label mt-16" htmlFor={codeId}>
          Mon code élève
        </label>
        <div className="row gap-8">
          <input
            id={codeId}
            className="input code grow"
            value={code}
            onChange={(e) => changeCode(formatStudentCode(e.target.value))}
            placeholder="ABC-1234"
            autoComplete="username"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            maxLength={8}
            aria-describedby={hintId}
            aria-invalid={lookup.state === "unknown"}
          />
          {qrScanSupported() && <IconButton icon="qr" label="Scanner ma carte" tone="soft" large onClick={() => setScanOpen(true)} />}
        </div>
        <div id={hintId} className="t-cap mt-8" aria-live="polite" style={{ minHeight: 18 }}>
          {lookup.state === "found" && (
            <span className="row gap-8 teal">
              <Icon name="check" size="sm" />
              {lookup.firstName} · compte trouvé
            </span>
          )}
          {lookup.state === "searching" && <span className="muted">Je cherche…</span>}
          {lookup.state === "unknown" && <span style={{ color: "#b33f3f" }}>Ce code n'existe pas. Vérifie ta carte.</span>}
          {lookup.state === "error" && <span style={{ color: "#b33f3f" }}>Pas de connexion. Réessaie dans un instant.</span>}
        </div>

        {lookup.state === "found" && (
          <section aria-labelledby="secret-title">
            <div className="row between mt-16">
              <h2 id="secret-title" className="t-label">
                Touche tes 3 images secrètes
              </h2>
              <SecretProgress count={selected.length} />
            </div>
            <div className="mt-12">
              <SecretGrid images={SECRET_IMAGES} selected={selected} onPick={pick} disabled={submitting || locked} showOrder={false} />
            </div>
            <div aria-live="assertive" className="mt-12">
              {error && <div className="notice error">{error}</div>}
              {locked && (
                <div className="notice amber">
                  <Icon name="clock" size="sm" />
                  <span>
                    Trop d'essais. Réessaie dans {minutes} minute{minutes > 1 ? "s" : ""}, ou demande à un parent.
                  </span>
                </div>
              )}
            </div>
          </section>
        )}

        <div className="actions">
          <Button variant="ghost" onClick={() => setHelpOpen(true)}>
            J'ai oublié (un parent reçoit un lien)
          </Button>
        </div>
      </div>

      <QrScanner
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onCode={onScanned}
      />

      <BottomSheet open={helpOpen} onClose={() => setHelpOpen(false)} labelledBy="help-title">
        <h2 id="help-title" className="t-h1 center mt-16">
          Pas de panique !
        </h2>
        <p className="t-body muted center mt-8">
          {isStudentCode(code)
            ? "Si ce code existe, ton parent va recevoir un e-mail pour retrouver ton code et choisir de nouvelles images."
            : "Demande à ton parent : il a reçu ton code élève par e-mail. Il peut aussi changer tes images secrètes."}
        </p>
        <Button
          block
          className="mt-24"
          onClick={() => {
            if (isStudentCode(code)) void api.requestParentHelp(code).catch(() => undefined);
            setHelpOpen(false);
          }}
        >
          {isStudentCode(code) ? "Prévenir mon parent" : "D'accord"}
        </Button>
      </BottomSheet>
    </main>
  );
}
