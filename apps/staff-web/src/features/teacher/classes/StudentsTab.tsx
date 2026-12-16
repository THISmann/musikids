import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import type { ClassDetail, Student } from "../../../services/api/contracts/classes";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { SelectField } from "../../../ui/components/fields";
import { Icon, type IconName } from "../../../ui/components/Icon";
import { Menu } from "../../../ui/components/Menu";
import { Modal } from "../../../ui/components/Modal";
import { Avatar, Bar, Empty, Note } from "../../../ui/components/primitives";
import { daysAgo, downloadText, plural, toCsv } from "../../../ui/format";
import { refreshShell } from "../../../ui/layout/StaffShell";

type Filter = "all" | "inactive" | "late";
const INACTIVE_DAYS = 7;

interface Props {
  cls: ClassDetail;
  onChanged: () => void;
  onPrintCards: (studentIds: string[]) => void;
  onAdd: () => void;
}

/** 7.4 Élèves de la classe : code, feuille de route, activité, menu d'actions. */
export function StudentsTab({ cls, onChanged, onPrintCards, onAdd }: Props) {
  const [params] = useSearchParams();
  const focusId = params.get("eleve");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [secret, setSecret] = useState<{ student: Student; images: string[] } | null>(null);
  const [moving, setMoving] = useState<Student | null>(null);
  const navigate = useNavigate();

  const averageStep = cls.students.length ? cls.students.reduce((n, s) => n + s.roadmap.step, 0) / cls.students.length : 0;
  const isLate = (s: Student) => s.roadmap.step < averageStep - 1.5;
  const inactiveCount = cls.students.filter((s) => s.lastActivityDays >= INACTIVE_DAYS).length;
  const lateCount = cls.students.filter(isLate).length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cls.students.filter(
      (s) =>
        (!q || s.firstName.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)) &&
        (filter === "all" || (filter === "inactive" ? s.lastActivityDays >= INACTIVE_DAYS : isLate(s))),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isLate dépend de cls.students
  }, [cls.students, query, filter]);

  useEffect(() => {
    if (focusId) document.getElementById(`row-${focusId}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focusId]);

  const allSelected = shown.length > 0 && shown.every((s) => selected.includes(s.id));
  const toggleAll = () => setSelected(allSelected ? [] : shown.map((s) => s.id));
  const toggle = (id: string) => setSelected((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]));

  function exportCsv() {
    const rows = [
      ["Prénom", "Âge", "Code élève", "Feuille de route", "Étape", "Dernière activité (jours)", "Devoirs rendus", "Appareil"],
      ...cls.students.map((s) => [s.firstName, s.age, s.code, s.roadmap.name, `${String(s.roadmap.step)}/${String(s.roadmap.total)}`, s.lastActivityDays, `${String(s.homeworkDone)}/${String(s.homeworkTotal)}`, s.device ?? "Aucun"]),
    ];
    downloadText(`${cls.name.replace(/[^\p{L}\p{N}]+/gu, "-")}-eleves.csv`, toCsv(rows));
  }

  async function remove(s: Student) {
    const ok = await confirmAction({
      title: `Retirer ${s.firstName} de ${cls.name} ?`,
      message: `${s.firstName} garde son compte, sa progression et ses cours. Ses devoirs en cours dans cette classe sont retirés.`,
      confirmLabel: "Retirer de la classe",
      danger: true,
    });
    if (!ok) return;
    try {
      await callApi("teacher.student.remove", { classId: cls.id, studentId: s.id });
      toast.success(`${s.firstName} a été retiré·e de la classe`);
      setSelected((sel) => sel.filter((x) => x !== s.id));
      onChanged();
      refreshShell();
    } catch (e) {
      toast.error(e);
    }
  }

  async function regenerate(s: Student) {
    const ok = await confirmAction({
      title: `Régénérer les images secrètes de ${s.firstName} ?`,
      message: "Les anciennes images ne fonctionneront plus et ses appareils seront déconnectés. Vous lui donnerez les nouvelles.",
      confirmLabel: "Régénérer",
    });
    if (!ok) return;
    try {
      const { images } = await callApi("teacher.student.regenerateSecret", { classId: cls.id, studentId: s.id });
      setSecret({ student: s, images });
    } catch (e) {
      toast.error(e);
    }
  }

  async function logoutDevices(s: Student) {
    const ok = await confirmAction({ title: `Déconnecter les appareils de ${s.firstName} ?`, message: "Utile si un téléphone a été perdu ou prêté. Il devra se reconnecter avec son code et ses images.", confirmLabel: "Déconnecter" });
    if (!ok) return;
    try {
      await callApi("teacher.student.logoutDevices", { classId: cls.id, studentId: s.id });
      toast.success(`Appareils de ${s.firstName} déconnectés`);
      onChanged();
    } catch (e) {
      toast.error(e);
    }
  }

  if (cls.students.length === 0) {
    return (
      <div className="wcard">
        <Empty icon="user-plus" title="Aucun élève pour l'instant">
          Ajoutez vos élèves avec leur code élève (ex. LEA-4821).
          <div className="mt-12">
            <button type="button" className="wbtn pri" onClick={onAdd}>
              <Icon name="user-plus" size={16} />
              Ajouter un élève
            </button>
          </div>
        </Empty>
      </div>
    );
  }

  return (
    <>
      <div className="row gap-12 wrap">
        <div className="input pill" style={{ width: 240 }}>
          <Icon name="search" size={16} />
          <input type="search" placeholder="Chercher un élève" aria-label="Chercher un élève" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={40} />
        </div>
        <div className="chips" role="group" aria-label="Filtrer les élèves">
          <button type="button" className="tag" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            Tous
          </button>
          <button type="button" className="tag" aria-pressed={filter === "inactive"} onClick={() => setFilter("inactive")}>
            Inactifs · {inactiveCount}
          </button>
          <button type="button" className="tag" aria-pressed={filter === "late"} onClick={() => setFilter("late")}>
            En retard sur la feuille de route · {lateCount}
          </button>
        </div>
        <span className="grow" />
        {selected.length > 0 && (
          <>
            <span className="t12 muted">{plural(selected.length, "élève sélectionné", "élèves sélectionnés")}</span>
            <button type="button" className="wbtn sm" onClick={() => onPrintCards(selected)}>
              <Icon name="printer" size={16} />
              Imprimer leurs cartes
            </button>
            <AsyncButton
              className="wbtn sm"
              onClick={async () => {
                for (const id of selected) await callApi("teacher.student.remind", { studentId: id });
                toast.success("Rappels envoyés");
              }}
            >
              <Icon name="bell" size={16} />
              Relancer
            </AsyncButton>
          </>
        )}
        <button type="button" className="wbtn sm" onClick={exportCsv}>
          <Icon name="download" size={16} />
          Exporter
        </button>
      </div>

      <div className="wcard flush">
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: 30 }}>
                  <input type="checkbox" className="cb" checked={allSelected} onChange={toggleAll} aria-label="Tout sélectionner" />
                </th>
                <th>Élève</th>
                <th>Code élève</th>
                <th>Feuille de route</th>
                <th>Dernière activité</th>
                <th>Devoirs rendus</th>
                <th className="hide-laptop">Appareil</th>
                <th>
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const entries: { label: string; icon: IconName; onSelect: () => void; danger?: boolean }[] = [
                  { label: "Voir sa progression", icon: "chart", onSelect: () => void navigate(`/prof/feuilles-de-route/${cls.roadmapId}?classe=${cls.id}&eleve=${s.id}`) },
                  { label: "Régénérer ses images secrètes", icon: "key", onSelect: () => void regenerate(s) },
                  { label: "Imprimer sa carte de connexion QR", icon: "printer", onSelect: () => onPrintCards([s.id]) },
                  { label: "Déconnecter ses appareils", icon: "logout", onSelect: () => void logoutDevices(s) },
                  { label: "Déplacer vers une autre classe", icon: "shuffle", onSelect: () => setMoving(s) },
                ];
                return (
                  <tr key={s.id} id={`row-${s.id}`} className={selected.includes(s.id) || focusId === s.id ? "sel" : undefined}>
                    <td>
                      <input type="checkbox" className="cb" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} aria-label={`Sélectionner ${s.firstName}`} />
                    </td>
                    <td>
                      <div className="who">
                        <Avatar name={s.firstName} tone={s.tone} size={32} />
                        <div>
                          <b>{s.firstName}</b>
                          <span>{s.age} ans</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="mono">{s.code}</span>
                    </td>
                    <td>
                      <div className="col" style={{ gap: 4 }}>
                        <span className="t12">
                          {s.roadmap.name} · étape {s.roadmap.step}/{s.roadmap.total}
                        </span>
                        <Bar value={(s.roadmap.step / s.roadmap.total) * 100} width={120} tone={isLate(s) ? "warn" : undefined} label={`Progression de ${s.firstName}`} />
                      </div>
                    </td>
                    <td style={{ color: s.lastActivityDays >= INACTIVE_DAYS ? "var(--error)" : undefined }}>{daysAgo(s.lastActivityDays)}</td>
                    <td>
                      {s.homeworkDone}/{s.homeworkTotal}
                    </td>
                    <td className="t12 muted hide-laptop">{s.device ?? "Aucun"}</td>
                    <td>
                      <Menu
                        label={`Actions pour ${s.firstName}`}
                        entries={[
                          ...entries,
                          { kind: "sep" },
                          { label: "Retirer de la classe", icon: "close", danger: true, onSelect: () => void remove(s) },
                          { kind: "note", text: `Retirer ${s.firstName} ne supprime pas son compte : il garde sa progression et ses cours.` },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && <Empty icon="search" title="Aucun élève ne correspond" />}
      </div>

      {secret && (
        <Modal title={`Nouvelles images de ${secret.student.firstName}`} onClose={() => setSecret(null)} width={460} footer={<button type="button" className="wbtn pri" onClick={() => setSecret(null)}>C'est noté</button>}>
          <p className="t13 muted">Donnez-les à {secret.student.firstName} en main propre, avec son code {secret.student.code}. Elles ne seront plus affichées ensuite.</p>
          <div className="row gap-16" style={{ justifyContent: "center" }}>
            {secret.images.map((img, i) => (
              <span key={i} className="arch a-mint" style={{ width: 72, height: 82, display: "grid", placeItems: "center", borderRadius: "999px 999px 16px 16px" }}>
                <Icon name={img as IconName} size={30} style={{ color: "var(--teal-700)" }} label={img} />
              </span>
            ))}
          </div>
          <Note icon="shield">Ses appareils ont été déconnectés : les anciennes images ne fonctionnent plus.</Note>
        </Modal>
      )}
      {moving && (
        <MoveModal
          student={moving}
          fromId={cls.id}
          onClose={() => setMoving(null)}
          onMoved={(target) => {
            toast.success(`${moving.firstName} est maintenant dans ${target}`);
            setMoving(null);
            onChanged();
            refreshShell();
          }}
        />
      )}
    </>
  );
}

function MoveModal({ student, fromId, onClose, onMoved }: { student: Student; fromId: string; onClose: () => void; onMoved: (className: string) => void }) {
  const classes = useQuery("teacher.classes", {});
  const options = (classes.data ?? []).filter((c) => c.id !== fromId);
  const [target, setTarget] = useState("");
  const chosen = target || options[0]?.id || "";
  return (
    <Modal
      title={`Déplacer ${student.firstName}`}
      onClose={onClose}
      width={460}
      footer={
        <>
          <button type="button" className="wbtn" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton
            className="wbtn pri"
            disabled={!chosen}
            onClick={async () => {
              await callApi("teacher.student.move", { classId: fromId, studentId: student.id, targetClassId: chosen });
              onMoved(options.find((c) => c.id === chosen)?.name ?? "");
            }}
          >
            Déplacer
          </AsyncButton>
        </>
      }
    >
      {options.length === 0 ? (
        <Note>Vous n'avez pas d'autre classe.</Note>
      ) : (
        <SelectField label="Classe de destination" value={chosen} onChange={setTarget} options={options.map((c) => ({ value: c.id, label: `${c.name} · ${c.schedule}` }))} />
      )}
      <Note tone="mint" icon="info">
        Sa progression et ses résultats le suivent. Il quitte les équipes et groupes de la classe actuelle.
      </Note>
    </Modal>
  );
}
