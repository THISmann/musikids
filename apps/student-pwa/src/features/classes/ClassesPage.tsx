import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useSession } from "../../services/session/sessionStore";
import { Icon } from "../../ui/components/Icon";
import { StudentCodeCard } from "../profile/StudentCodeCard";
import { ArchArt } from "../shared/ArchArt";
import { relativeTime } from "../shared/format";
import { ErrorState, LoadingState } from "../shared/states";
import { useClasses } from "../shared/useLearningData";
import { LockedClassSheet } from "./LockedClassSheet";

/** 5.0 Mes classes. En mode découverte : 1.5 classe verrouillée. */
export function ClassesPage() {
  const guest = useSession((s) => s.status === "guest");
  return guest ? <GuestClasses /> : <StudentClasses />;
}

function GuestClasses() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);
  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <h1 className="t-h1">Mes classes</h1>
        </header>
        <div className="tile a-grey col gap-12 mt-24 center" style={{ padding: 24, alignItems: "center" }}>
          <Icon name="lock" size="lg" style={{ color: "var(--ink-600)" }} />
          <p className="t-body">Connecte-toi pour voir ta classe, tes devoirs et les quiz en direct.</p>
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
            En savoir plus
          </button>
        </div>
      </div>
      <LockedClassSheet open={open} onClose={() => setOpen(false)} onLogin={() => void navigate("/connexion")} onSignup={() => void navigate("/inscription/1")} />
    </main>
  );
}

function StudentClasses() {
  const profile = useSession((s) => s.profile);
  const { classes, notifications, status, retry } = useClasses();

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <h1 className="t-h1">Mes classes</h1>
          <Link to="/devoirs" className="btn btn-outline" style={{ padding: "0 18px" }}>
            Mes devoirs
          </Link>
        </header>

        {status === "error" && !classes && <ErrorState onRetry={retry} />}
        {!classes && status !== "error" && <LoadingState />}

        <div className="two-cols mt-16">
          <div className="col gap-16">
            {notifications?.slice(0, 2).map((n) => (
              <div key={n.id} className="card row gap-12" style={{ padding: 14, border: "1.5px solid var(--mint-300)" }} role="status">
                <span className="avatar a-mint" style={{ color: "var(--teal-700)" }} aria-hidden="true">
                  <Icon name="bell" />
                </span>
                <div className="grow">
                  <div className="t-label">{n.text}</div>
                  <div className="t-cap muted">
                    {n.detail} · {relativeTime(n.at)}
                  </div>
                </div>
              </div>
            ))}
            {classes?.length === 0 && (
              <div className="card" style={{ padding: 16 }}>
                <div className="t-label">Tu n'es dans aucune classe pour l'instant.</div>
                <p className="t-cap muted mt-4">Ton professeur t'ajoutera grâce à ton code élève.</p>
              </div>
            )}
            {classes?.map((c) => {
              const todo = c.items.filter((i) => (i.kind === "homework" || i.kind === "recording") && i.status === "todo").length;
              return (
                <Link key={c.id} to={`/classes/${c.id}`} className="card row gap-16" style={{ padding: 14, textDecoration: "none" }}>
                  <ArchArt art="ill-recorder" color={c.color} height={96} style={{ width: 64, flex: "none" }} />
                  <div className="grow">
                    <h2 className="t-h2">{c.name}</h2>
                    <div className="t-cap muted">
                      {c.teacher} · {c.studentCount} élèves
                    </div>
                    <div className="row gap-8 mt-8 wrap">
                      <span className="chip sm soft">{c.schedule}</span>
                      {todo > 0 && (
                        <span className="chip sm soft" style={{ color: "var(--rose-600)" }}>
                          {todo} devoir{todo > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  </div>
                  <Icon name="chev" />
                </Link>
              );
            })}
          </div>

          {profile && (
            <section aria-labelledby="other-class">
              <h2 id="other-class" className="t-h2">
                Une autre classe ?
              </h2>
              <p className="t-cap muted mt-8">Montre ton code à ton professeur. Toi, tu n'as rien à saisir.</p>
              <div className="mt-12">
                <StudentCodeCard code={profile.code} />
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
