import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { formatDecimal } from "@musikids/music-core/exercises/scoring";
import { currentStreak } from "../../services/progress/activity";
import { usePractice } from "../../services/progress/practice";
import { useSession } from "../../services/session/sessionStore";
import { Button, ButtonLink } from "../../ui/components/Button";
import { ProgressBar } from "../../ui/components/controls";
import { Icon, Illustration } from "../../ui/components/Icon";
import { AvatarBadge } from "../../ui/components/pickers";
import { ClassItemRow } from "../classes/ClassItemRow";
import { itemLink } from "../classes/classItems";
import { LockedClassSheet } from "../classes/LockedClassSheet";
import { currentStepNumber, moduleToResume, totalStars } from "../courses/roadmap";
import { ArchArt } from "../shared/ArchArt";
import { LoadingState } from "../shared/states";
import { useClasses, useCurriculum } from "../shared/useLearningData";

/** 3.1 Accueil connecté, ou 1.4 Accueil du mode découverte. */
export function HomePage() {
  const guest = useSession((s) => s.status === "guest");
  return guest ? <GuestHome /> : <StudentHome />;
}

function StudentHome() {
  const profile = useSession((s) => s.profile);
  const { curriculum, progress } = useCurriculum();
  const { classes } = useClasses();
  const streak = currentStreak();
  const points = usePractice((s) => s.daily?.points.total);
  const loadPractice = usePractice((s) => s.load);
  useEffect(() => {
    void loadPractice();
  }, [loadPractice]);

  const resume = curriculum ? moduleToResume(curriculum.modules, progress) : undefined;
  const resumeNumber = resume ? currentStepNumber(resume, progress) : 0;
  const resumeStep = resume?.steps.find((s) => s.number === resumeNumber);
  const items = classes?.flatMap((c) => c.items) ?? [];
  const live = items.find((i) => (i.kind === "live" || i.kind === "team") && i.status === "todo");
  const liveClass = classes?.find((c) => live !== undefined && c.items.includes(live));
  const homework = items.filter((i) => (i.kind === "homework" || i.kind === "recording") && i.status === "todo");

  // Session en cours de restauration (serveur lent ou redémarré) : un indicateur plutôt qu'une page vide.
  if (!profile) {
    return (
      <main id="main" className="screen bg-soft">
        <div className="content">
          <LoadingState />
        </div>
      </main>
    );
  }

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <div>
            <div className="t-cap muted">Bonjour</div>
            <h1 className="t-h1">{profile.firstName}</h1>
          </div>
          <div className="row gap-8">
            {streak > 0 && (
              <span className="chip soft" style={{ color: "#B25A22" }}>
                <Icon name="flame" size="sm" style={{ color: "#E07A3F" }} />
                {streak} jour{streak > 1 ? "s" : ""}
              </span>
            )}
            {points !== undefined && (
              <Link to="/quotidien" className="chip soft" style={{ color: "var(--amber-700)", textDecoration: "none" }} aria-label={`${String(points)} points`}>
                <Icon name="crown" size="sm" style={{ color: "var(--star)" }} />
                {points} pts
              </Link>
            )}
            {curriculum && (
              <span className="chip soft" style={{ color: "var(--amber-700)" }}>
                <Icon name="star" size="sm" style={{ color: "var(--star)" }} />
                {formatDecimal(totalStars(curriculum.modules, progress))}
              </span>
            )}
            <Link to="/profil" aria-label="Mon profil">
              <AvatarBadge avatar={profile.avatar} />
            </Link>
          </div>
        </header>

        <div className="two-cols mt-16">
          <div className="col gap-16">
            {live && (
              <div className="tile row gap-12 a-teal" style={{ padding: "14px 16px" }}>
                <div className="grow">
                  <div className="badge-live">En direct</div>
                  <div className="t-label mt-8">
                    {live.title} · {liveClass?.teacher}
                  </div>
                </div>
                <ButtonLink to={itemLink(live) ?? "/classes"} variant="pill">
                  Rejoindre
                </ButtonLink>
              </div>
            )}
            {resume && resumeStep && (
              <Link to={`/cours/${resume.id}/etape/${resumeStep.id}`} className="card row gap-16" style={{ padding: 14, textDecoration: "none" }}>
                <ArchArt art={resume.illustration} color={resume.color} height={96} style={{ width: 64 }} />
                <div className="grow">
                  <div className="t-cap muted">Continuer ma route</div>
                  <div className="t-h2">{resumeStep.title}</div>
                  <div className="t-cap muted">
                    {resume.name} · étape {resumeNumber} sur {resume.totalSteps}
                  </div>
                  <ProgressBar value={(resumeNumber - 1) / resume.totalSteps} wide className="mt-8" label={`Progression ${resume.name}`} />
                </div>
                <span className="icon-btn primary" aria-hidden="true">
                  <Icon name="play" />
                </span>
              </Link>
            )}
          </div>

          <section aria-labelledby="hw-title">
            <div className="section-head" style={{ marginTop: 0 }}>
              <h2 id="hw-title" className="t-h2">
                Devoirs de ma classe
              </h2>
              <Link to="/devoirs">Tout voir</Link>
            </div>
            {homework.length === 0 ? (
              <p className="t-cap muted mt-8">Aucun devoir pour le moment. Profite des ateliers !</p>
            ) : (
              <ul style={{ listStyle: "none" }}>
                {homework.map((item) => (
                  <li key={item.id}>
                    <ClassItemRow item={item} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function GuestHome() {
  const navigate = useNavigate();
  const [lockedOpen, setLockedOpen] = useState(false);

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <div>
            <div className="t-cap muted">Mode découverte</div>
            <h1 className="t-h1">Bonjour !</h1>
          </div>
          <ButtonLink to="/connexion" variant="outline" style={{ padding: "0 18px" }}>
            Me connecter
          </ButtonLink>
        </header>
        <div className="tile row gap-12 a-teal mt-16" style={{ padding: "14px 16px" }}>
          <div className="grow">
            <div className="t-label">Crée ton compte, c'est gratuit</div>
            <div className="t-cap" style={{ opacity: 0.85, marginTop: 2 }}>
              Garde tes étoiles et rejoins ta classe
            </div>
          </div>
          <ButtonLink to="/inscription/1" variant="pill">
            Créer
          </ButtonLink>
        </div>
        <div className="section-head">
          <h2 className="t-h2">Gratuit pour toi</h2>
          <Link to="/ateliers">Tout voir</Link>
        </div>
        <div className="tile-grid mt-12">
          <Link to="/cours/solfege" className="tile a-mint col between" style={{ minHeight: 150, textDecoration: "none" }}>
            <Illustration name="ill-staff" width={88} height={60} />
            <span>
              <span className="t-label" style={{ display: "block" }}>
                Solfège
              </span>
              <span className="t-cap muted">Les bases · étapes 1 à 8</span>
            </span>
          </Link>
          <Link to="/exercice/clapback?card=1" className="tile a-sand col between" style={{ minHeight: 150, textDecoration: "none" }}>
            <Illustration name="ill-conga" width={48} height={66} className="ill wood" />
            <span>
              <span className="t-label" style={{ display: "block" }}>
                Clapback
              </span>
              <span className="t-cap muted">Une main · cartes 1 à 3</span>
            </span>
          </Link>
          <Link to="/exercice/lecture-notes?clef=treble" className="tile a-peach col between" style={{ minHeight: 150, textDecoration: "none" }}>
            <Illustration name="ill-piano" width={84} height={50} />
            <span>
              <span className="t-label" style={{ display: "block" }}>
                Les notes
              </span>
              <span className="t-cap muted">Reconnaître Do Ré Mi</span>
            </span>
          </Link>
          <Link to="/exercice/canon" className="tile a-lilac col between" style={{ minHeight: 150, textDecoration: "none" }}>
            <span className="icon-btn white" aria-hidden="true">
              <Icon name="music" />
            </span>
            <span>
              <span className="t-label" style={{ display: "block" }}>
                Canons
              </span>
              <span className="t-cap muted">Entre quand c'est ton tour</span>
            </span>
          </Link>
          <button type="button" className="tile a-grey col between" style={{ minHeight: 150, textAlign: "left", color: "var(--ink-600)" }} onClick={() => setLockedOpen(true)}>
            <span className="icon-btn white" aria-hidden="true">
              <Icon name="lock" />
            </span>
            <span>
              <span className="t-label" style={{ display: "block", color: "var(--ink-900)" }}>
                Ma classe
              </span>
              <span className="t-cap">Connecte-toi pour la voir</span>
            </span>
          </button>
        </div>
        <div className="mt-24">
          <Button variant="ghost" onClick={() => void navigate("/calibration")}>
            Régler le son avant le rythme
          </Button>
        </div>
      </div>
      <LockedClassSheet
        open={lockedOpen}
        onClose={() => setLockedOpen(false)}
        onLogin={() => void navigate("/connexion")}
        onSignup={() => void navigate("/inscription/1")}
      />
    </main>
  );
}
