import { useState } from "react";
import { NavLink, useParams } from "react-router";
import { useQuery } from "../../../services/useApi";
import { Icon } from "../../../ui/components/Icon";
import { ErrorState, PageSkeleton } from "../../../ui/components/primitives";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";
import { AddStudentModal } from "./AddStudentModal";
import { AnnouncementsTab } from "./AnnouncementsTab";
import { ClassHomeworkTab, ClassQuizTab } from "./ClassActivityTabs";
import { InstallSheetModal, LoginCardsModal } from "./LoginCards";
import { SettingsTab } from "./SettingsTab";
import { StudentsTab } from "./StudentsTab";
import { TeamsTab } from "./TeamsTab";

const TABS = [
  { id: "", label: "Élèves" },
  { id: "equipes", label: "Groupes et équipes" },
  { id: "devoirs", label: "Devoirs" },
  { id: "quiz", label: "Quiz" },
  { id: "annonces", label: "Annonces" },
  { id: "reglages", label: "Réglages" },
] as const;

type Sheet = { kind: "add" } | { kind: "cards"; studentIds: string[] | null } | { kind: "install" } | null;

/** 7.4 à 7.6 : page d'une classe (élèves, équipes et groupes, devoirs, quiz, annonces, réglages). */
export default function ClassPage() {
  const { classId = "", tab = "" } = useParams();
  const query = useQuery("teacher.class", { classId });
  const homework = useQuery("teacher.homework.list", { classId });
  const [sheet, setSheet] = useState<Sheet>(null);
  const cls = query.data;

  if (query.error) {
    return (
      <Page title="Classe">
        <ErrorState message="Cette classe est introuvable ou ne fait pas partie de vos classes." onRetry={() => void query.reload()} />
      </Page>
    );
  }
  if (!cls) {
    return (
      <Page title="Classe" crumb="Classes">
        <PageSkeleton />
      </Page>
    );
  }

  const homeworkCount = homework.data?.items.filter((h) => h.status !== "draft").length;
  const labelOf = (id: string, label: string) => {
    if (id === "") return `${label} · ${String(cls.students.length)}`;
    if (id === "devoirs" && homeworkCount !== undefined) return `${label} · ${String(homeworkCount)}`;
    return label;
  };

  return (
    <Page
      title={cls.name}
      crumb={<Crumbs items={[{ label: "Classes", to: "/prof/classes" }, { label: `${cls.schedule} · ${cls.year}` }]} />}
      actions={
        <>
          <button type="button" className="wbtn" onClick={() => setSheet({ kind: "install" })}>
            <Icon name="file" size={16} />
            Fiche d'installation
          </button>
          <button type="button" className="wbtn" onClick={() => setSheet({ kind: "cards", studentIds: null })}>
            <Icon name="printer" size={16} />
            Cartes de connexion QR
          </button>
          <button type="button" className="wbtn pri" onClick={() => setSheet({ kind: "add" })}>
            <Icon name="user-plus" size={16} />
            Ajouter un élève
          </button>
        </>
      }
    >
      <nav className="wtabs" aria-label="Sections de la classe">
        {TABS.map((t) => (
          <NavLink key={t.id} to={`/prof/classes/${classId}${t.id ? `/${t.id}` : ""}`} end replace>
            {labelOf(t.id, t.label)}
          </NavLink>
        ))}
      </nav>

      {tab === "" && <StudentsTab cls={cls} onChanged={() => void query.reload()} onPrintCards={(ids) => setSheet({ kind: "cards", studentIds: ids })} onAdd={() => setSheet({ kind: "add" })} />}
      {tab === "equipes" && <TeamsTab cls={cls} onChanged={() => void query.reload()} />}
      {tab === "devoirs" && <ClassHomeworkTab classId={cls.id} query={homework} />}
      {tab === "quiz" && <ClassQuizTab classId={cls.id} />}
      {tab === "annonces" && <AnnouncementsTab cls={cls} onChanged={() => void query.reload()} />}
      {tab === "reglages" && <SettingsTab cls={cls} onChanged={() => void query.reload()} />}

      {sheet?.kind === "add" && (
        <AddStudentModal
          cls={cls}
          onClose={() => setSheet(null)}
          onAdded={() => {
            void query.reload();
          }}
        />
      )}
      {sheet?.kind === "cards" && (
        <LoginCardsModal cls={cls} students={sheet.studentIds ? cls.students.filter((s) => sheet.studentIds?.includes(s.id)) : cls.students} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === "install" && <InstallSheetModal cls={cls} onClose={() => setSheet(null)} />}
    </Page>
  );
}
