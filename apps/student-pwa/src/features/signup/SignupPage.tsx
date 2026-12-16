import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { isApiError } from "../../services/api";
import {
  AVATARS,
  FirstNameSchema,
  INSTRUMENTS,
  INTERESTS,
  SECRET_IMAGES,
  SECRET_LENGTH,
  SignupRequestSchema,
  type Instrument,
  type Level,
} from "../../services/api/contracts";
import { useProgress } from "../../services/progress/progressStore";
import { useSession } from "../../services/session/sessionStore";
import { Button, IconButton } from "../../ui/components/Button";
import { Chip, ProgressBar, Segmented } from "../../ui/components/controls";
import { Icon, Illustration, type IllustrationName } from "../../ui/components/Icon";
import { IMAGE_STYLE } from "../../ui/components/imageStyles";
import { AvatarBadge, SecretGrid } from "../../ui/components/pickers";
import { SIGNUP_STEPS, useSignupDraft } from "./signupDraft";

/** Parcours 2 : une question par écran (2.1 à 2.7). */
export default function SignupPage() {
  const params = useParams();
  const step = Number(params.step ?? "1");
  const status = useSession((s) => s.status);
  if (status === "authenticated") return <Navigate to="/accueil" replace />;
  if (!Number.isInteger(step) || step < 1 || step > SIGNUP_STEPS) return <Navigate to="/inscription/1" replace />;
  return <SignupStep step={step} />;
}

function SignupStep({ step }: { step: number }) {
  const navigate = useNavigate();
  const draft = useSignupDraft((s) => s.draft);

  // On ne saute pas d'étape : retour à la première étape incomplète.
  const firstIncomplete = [
    FirstNameSchema.safeParse(draft.firstName).success,
    draft.age !== null,
    true,
    draft.level !== null,
    true,
    draft.images.length === SECRET_LENGTH,
  ].findIndex((ok) => !ok);
  if (firstIncomplete >= 0 && firstIncomplete + 1 < step) return <Navigate to={`/inscription/${firstIncomplete + 1}`} replace />;

  const go = (n: number) => void navigate(`/inscription/${n}`);
  const back = () => (step === 1 ? void navigate("/commencer") : go(step - 1));

  switch (step) {
    case 1:
      return <NameStep onBack={back} onNext={() => go(2)} />;
    case 2:
      return <AgeStep onBack={back} onNext={() => go(3)} />;
    case 3:
      return <InstrumentStep onBack={back} onNext={() => go(4)} />;
    case 4:
      return <LevelStep onBack={back} onNext={() => go(5)} />;
    case 5:
      return <InterestsStep onBack={back} onNext={() => go(6)} />;
    case 6:
      return <SecretStep onBack={back} onNext={() => go(7)} />;
    default:
      return <ParentStep onBack={back} />;
  }
}

function StepFrame({
  step,
  onBack,
  title,
  subtitle,
  children,
  footer,
  extra,
  background = "bg-soft",
}: {
  step: number;
  onBack: () => void;
  title: ReactNode;
  subtitle?: string;
  children: ReactNode;
  footer: ReactNode;
  extra?: ReactNode;
  background?: string;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), [step]);
  return (
    <main id="main" className={`screen ${background}`}>
      <div className="content narrow">
        <div className="topbar">
          <IconButton icon="back" label="Retour" onClick={onBack} tone={background === "bg-level" ? "white" : "default"} />
          <div className="grow" />
          {extra}
          <span className="t-cap muted">
            {step} / {SIGNUP_STEPS}
          </span>
        </div>
        <h1 ref={headingRef} tabIndex={-1} className="t-h1 mt-8" style={{ outline: "none" }}>
          {title}
        </h1>
        {subtitle && <p className="t-cap muted mt-8">{subtitle}</p>}
        {children}
        <div className="actions">
          <ProgressBar value={step / SIGNUP_STEPS} label={`Étape ${step} sur ${SIGNUP_STEPS}`} />
          {footer}
        </div>
      </div>
    </main>
  );
}

interface StepProps {
  onBack: () => void;
  onNext: () => void;
}

function NameStep({ onBack, onNext }: StepProps) {
  const { draft, update } = useSignupDraft();
  const [touched, setTouched] = useState(false);
  const inputId = useId();
  const parsed = FirstNameSchema.safeParse(draft.firstName);
  const error = touched && !parsed.success ? parsed.error.issues[0]?.message : undefined;

  return (
    <StepFrame
      step={1}
      onBack={onBack}
      title={
        <>
          Comment
          <br />
          t'appelles-tu ?
        </>
      }
      subtitle="Ton prénom seulement, pas ton nom de famille."
      footer={
        <Button variant="outline" disabled={!parsed.success} onClick={onNext}>
          Suivant
        </Button>
      }
    >
      <form
        className="mt-24"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed.success) onNext();
          else setTouched(true);
        }}
      >
        <label htmlFor={inputId} className="visually-hidden">
          Prénom
        </label>
        <input
          id={inputId}
          className="input"
          value={draft.firstName}
          onChange={(e) => update({ firstName: e.target.value.slice(0, 20) })}
          onBlur={() => setTouched(true)}
          autoComplete="off"
          autoCapitalize="words"
          maxLength={20}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-err` : undefined}
          placeholder="Ton prénom"
        />
        {error && (
          <p id={`${inputId}-err`} className="field-error" role="alert">
            {error}
          </p>
        )}
      </form>
      <h2 className="t-label mt-32">Choisis ton avatar</h2>
      <div className="grid-4 mt-16" role="radiogroup" aria-label="Avatar" style={{ justifyItems: "center", gap: 16 }}>
        {AVATARS.map((avatar) => (
          <button
            key={avatar}
            type="button"
            role="radio"
            aria-checked={draft.avatar === avatar}
            aria-label={IMAGE_STYLE[avatar].label}
            className="avatar-choice"
            onClick={() => update({ avatar })}
          >
            <AvatarBadge avatar={avatar} size="lg" />
          </button>
        ))}
      </div>
    </StepFrame>
  );
}

const AGES = [5, 6, 7, 8, 9, 10, 11, 12, 13];

function AgeStep({ onBack, onNext }: StepProps) {
  const { draft, update } = useSignupDraft();
  return (
    <StepFrame
      step={2}
      onBack={onBack}
      title={
        <>
          Quel âge
          <br />
          as-tu ?
        </>
      }
      footer={
        <Button variant="outline" disabled={draft.age === null} onClick={onNext}>
          Suivant
        </Button>
      }
    >
      <div className="grid-3 mt-32" role="radiogroup" aria-label="Âge">
        {AGES.map((age) => (
          <button
            key={age}
            type="button"
            role="radio"
            aria-checked={draft.age === age}
            className="answer age-choice"
            onClick={() => update({ age })}
          >
            {age === 13 ? "13 et +" : age}
          </button>
        ))}
      </div>
      <div className="notice amber mt-24">
        <Icon name="heart" size="sm" />
        <span>On adapte les exercices à ton âge. Un parent validera ton compte à la fin.</span>
      </div>
    </StepFrame>
  );
}

const INSTRUMENT_INFO: Record<Instrument, { name: string; tags: string[]; ill: IllustrationName | null; arch: string; w: number; h: number; wood?: boolean }> = {
  violin: { name: "Violon", tags: ["Cordes", "Clé de sol"], ill: "ill-violin", arch: "a-mint", w: 110, h: 260 },
  piano: { name: "Piano", tags: ["Clavier", "Clés de sol et de fa"], ill: "ill-piano", arch: "a-peach", w: 170, h: 110 },
  guitar: { name: "Guitare", tags: ["Cordes", "Clé de sol"], ill: "ill-guitar", arch: "a-pink", w: 120, h: 260 },
  clarinet: { name: "Clarinette", tags: ["Bois", "Clé de sol"], ill: "ill-clarinet", arch: "a-lilac", w: 60, h: 270 },
  recorder: { name: "Flûte à bec", tags: ["Bois", "Clé de sol"], ill: "ill-recorder", arch: "a-sand", w: 44, h: 250 },
  percussion: { name: "Percussions", tags: ["Rythme"], ill: "ill-conga", arch: "a-sand", w: 150, h: 200, wood: true },
  none: { name: "Pas encore d'instrument", tags: ["Je découvre"], ill: null, arch: "a-grey", w: 120, h: 140 },
};

function InstrumentStep({ onBack, onNext }: StepProps) {
  const { draft, update } = useSignupDraft();
  const index = INSTRUMENTS.indexOf(draft.instrument);
  const info = INSTRUMENT_INFO[draft.instrument];
  const move = (delta: number) => update({ instrument: INSTRUMENTS[(index + delta + INSTRUMENTS.length) % INSTRUMENTS.length] ?? "violin" });
  const prev = INSTRUMENT_INFO[INSTRUMENTS[(index - 1 + INSTRUMENTS.length) % INSTRUMENTS.length] ?? "violin"];
  const next = INSTRUMENT_INFO[INSTRUMENTS[(index + 1) % INSTRUMENTS.length] ?? "violin"];

  return (
    <StepFrame
      step={3}
      onBack={onBack}
      title={
        <>
          Quel instrument
          <br />
          joues-tu ?
        </>
      }
      footer={
        <Button variant="outline" onClick={onNext}>
          Suivant
        </Button>
      }
    >
      <div
        className="carousel mt-16"
        role="group"
        aria-roledescription="carrousel"
        aria-label="Instruments"
      >
        <div className={`arch ${prev.arch} carousel-side left`} aria-hidden="true" />
        <div className={`arch ${info.arch} carousel-main`}>
          {info.ill ? (
            <Illustration name={info.ill} width={`${(info.w / 200) * 100}%`} height={`${(info.h / 310) * 100}%`} className={`ill carousel-ill${info.wood ? " wood" : ""}`} />
          ) : (
            <span className="carousel-ill-none" aria-hidden="true">
              <Icon name="music" style={{ width: 64, height: 64 }} />
            </span>
          )}
        </div>
        <div className={`arch ${next.arch} carousel-side right`} aria-hidden="true" />
        <IconButton icon="back" label="Instrument précédent" tone="white" className="carousel-btn left" onClick={() => move(-1)} />
        <IconButton icon="chev" label="Instrument suivant" tone="white" className="carousel-btn right" onClick={() => move(1)} />
      </div>
      <p className="center t-h2 mt-8" aria-live="polite">
        {info.name}
      </p>
      <div className="row gap-8 mt-8" style={{ justifyContent: "center" }}>
        {info.tags.map((t) => (
          <span key={t} className="chip soft">
            {t}
          </span>
        ))}
      </div>
    </StepFrame>
  );
}

const LEVELS: { value: Exclude<Level, "unknown">; name: string; caption: string }[] = [
  { value: "eveil", name: "Éveil", caption: "Je découvre (5-7 ans)" },
  { value: "initiation", name: "Initiation", caption: "Je commence à lire les notes" },
  { value: "cycle1", name: "Cycle 1", caption: "Je lis déjà la musique" },
];

function LevelStep({ onBack, onNext }: StepProps) {
  const { draft, update } = useSignupDraft();
  return (
    <StepFrame
      step={4}
      onBack={onBack}
      background="bg-level"
      title={
        <>
          Où en es-tu
          <br />
          en musique ?
        </>
      }
      footer={
        <Button variant="outline" disabled={draft.level === null} onClick={onNext}>
          Suivant
        </Button>
      }
    >
      <div className="col gap-12" style={{ marginTop: 40 }} role="radiogroup" aria-label="Niveau">
        {LEVELS.map((l) => (
          <button key={l.value} type="button" role="radio" aria-checked={draft.level === l.value} className="level" onClick={() => update({ level: l.value })}>
            {l.name}
            <small>{l.caption}</small>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={draft.level === "unknown"} className="level link" onClick={() => update({ level: "unknown" })}>
          Je ne sais pas → on choisit pour toi
        </button>
      </div>
    </StepFrame>
  );
}

function InterestsStep({ onBack, onNext }: StepProps) {
  const { draft, update } = useSignupDraft();
  return (
    <StepFrame
      step={5}
      onBack={onBack}
      title={
        <>
          Qu'est-ce que
          <br />
          tu aimes ?
        </>
      }
      subtitle="Choisis autant que tu veux."
      extra={
        <button type="button" className="t-cap teal" style={{ textDecoration: "underline", textUnderlineOffset: 3, minHeight: 44, padding: "0 8px" }} onClick={onNext}>
          Passer
        </button>
      }
      footer={
        <Button variant="outline" onClick={onNext}>
          Suivant
        </Button>
      }
    >
      <div className="chips mt-24">
        {INTERESTS.map((interest) => {
          const on = draft.interests.includes(interest);
          return (
            <Chip
              key={interest}
              selected={on}
              onToggle={() => update({ interests: on ? draft.interests.filter((i) => i !== interest) : [...draft.interests, interest] })}
            >
              {interest}
            </Chip>
          );
        })}
      </div>
      <h2 className="t-label mt-32">Je lis les notes en…</h2>
      <Segmented
        className="mt-12"
        label="Nom des notes"
        value={draft.naming}
        onChange={(naming) => update({ naming })}
        options={[
          { value: "latin", label: "Do Ré Mi" },
          { value: "letters", label: "C D E" },
        ]}
      />
    </StepFrame>
  );
}

function SecretStep({ onBack, onNext }: StepProps) {
  const { draft, update } = useSignupDraft();
  return (
    <StepFrame
      step={6}
      onBack={onBack}
      title={
        <>
          Choisis tes 3
          <br />
          images secrètes
        </>
      }
      subtitle="C'est ton mot de passe : retiens-les et garde-les pour toi !"
      footer={
        <Button variant="outline" disabled={draft.images.length !== SECRET_LENGTH} onClick={onNext}>
          Suivant
        </Button>
      }
    >
      <div className="mt-24">
        <SecretGrid
          images={SECRET_IMAGES}
          selected={draft.images}
          onPick={(image) =>
            update({
              images: draft.images.includes(image)
                ? draft.images.filter((i) => i !== image)
                : [...draft.images, image].slice(0, SECRET_LENGTH),
            })
          }
        />
      </div>
      <p className="t-cap muted mt-16" aria-live="polite">
        {draft.images.length} / {SECRET_LENGTH} images choisies. Retiens bien l'ordre !
      </p>
    </StepFrame>
  );
}

function ParentStep({ onBack }: { onBack: () => void }) {
  const navigate = useNavigate();
  const { draft, update, reset } = useSignupDraft();
  const signup = useSession((s) => s.signup);
  const emailId = useId();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request = {
    firstName: draft.firstName,
    avatar: draft.avatar,
    age: draft.age ?? 0,
    instrument: draft.instrument,
    level: draft.level ?? "unknown",
    interests: draft.interests,
    naming: draft.naming,
    images: draft.images,
    parentEmail: draft.parentEmail.trim(),
    parentConsent: draft.parentConsent,
  };
  const parsed = SignupRequestSchema.safeParse(request);
  const emailError = draft.parentEmail && !SignupRequestSchema.shape.parentEmail.safeParse(draft.parentEmail.trim()).success;

  async function submit() {
    if (!parsed.success) return;
    setSubmitting(true);
    setError(null);
    try {
      await signup(parsed.data);
      await useProgress.getState().adoptGuestProgress();
      await useProgress.getState().load();
      reset();
      void navigate("/bienvenue", { replace: true });
    } catch (e) {
      setError(isApiError(e, "network") ? "Pas de connexion Internet. Réessaie dans un instant." : "La création du compte n'a pas marché. Réessaie.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <StepFrame
      step={7}
      onBack={onBack}
      title={
        <>
          Un parent valide
          <br />
          ton compte
        </>
      }
      footer={
        <Button block disabled={!parsed.success || submitting} onClick={() => void submit()}>
          {submitting ? "Création…" : "Créer mon compte"}
        </Button>
      }
    >
      <p className="t-body muted mt-8">Donne le téléphone à un adulte pour cette étape.</p>
      <form
        className="mt-24"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="field-label" htmlFor={emailId}>
          E-mail d'un parent
        </label>
        <input
          id={emailId}
          type="email"
          className="input"
          style={{ fontSize: 15 }}
          value={draft.parentEmail}
          onChange={(e) => update({ parentEmail: e.target.value.slice(0, 254) })}
          autoComplete="email"
          inputMode="email"
          aria-invalid={Boolean(emailError)}
          placeholder="parent@exemple.fr"
        />
        {emailError && <p className="field-error">Adresse e-mail invalide</p>}
        <label className="checkbox mt-16">
          <input type="checkbox" checked={draft.parentConsent} onChange={(e) => update({ parentConsent: e.target.checked })} />
          <span className="t-cap">Je suis le parent ou le responsable légal et j'accepte les conditions d'utilisation.</span>
        </label>
      </form>
      <ul className="mt-16" style={{ listStyle: "none" }}>
        {[
          { icon: "check" as const, bg: "a-mint", color: "var(--teal-700)", title: "Valide le compte", text: "Lien reçu par e-mail, valable 7 jours" },
          { icon: "lock" as const, bg: "a-peach", color: "var(--wood-500)", title: "Aide en cas d'oubli", text: "Retrouve le code, change les images" },
          { icon: "bell" as const, bg: "a-pink", color: "var(--rose-600)", title: "Suit les progrès", text: "Résumé de la semaine (facultatif)" },
        ].map((item) => (
          <li key={item.title} className="list-row">
            <span className={`avatar sm ${item.bg}`} style={{ color: item.color }} aria-hidden="true">
              <Icon name={item.icon} size="sm" />
            </span>
            <span className="meta">
              <b>{item.title}</b>
              <span>{item.text}</span>
            </span>
          </li>
        ))}
      </ul>
      {error && (
        <div className="notice error mt-12" role="alert">
          {error}
        </div>
      )}
    </StepFrame>
  );
}
