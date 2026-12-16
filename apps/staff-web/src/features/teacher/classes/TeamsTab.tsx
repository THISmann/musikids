import { useState } from "react";
import type { ClassDetail, Group, Team } from "../../../services/api/contracts/classes";
import { callApi } from "../../../services/useApi";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { Checkbox, TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Menu, type MenuEntry } from "../../../ui/components/Menu";
import { Modal } from "../../../ui/components/Modal";
import { Avatar, Empty, Tag } from "../../../ui/components/primitives";
import { CLASS_HEX, plural } from "../../../ui/format";
import { AnnouncementComposer } from "./AnnouncementsTab";
import { ClassSettingsCard } from "./SettingsTab";

/** 7.6 Équipes permanentes, groupes de travail, réglages et annonce. */
export function TeamsTab({ cls, onChanged }: { cls: ClassDetail; onChanged: () => void }) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [naming, setNaming] = useState<{ team: Team | null } | null>(null);
  const [grouping, setGrouping] = useState(false);
  const byId = new Map(cls.students.map((s) => [s.id, s]));
  const unassigned = cls.students.filter((s) => !cls.teams.some((t) => t.memberIds.includes(s.id)));

  async function run(work: () => Promise<unknown>, message?: string) {
    try {
      await work();
      if (message) toast.success(message);
      onChanged();
    } catch (e) {
      toast.error(e);
    }
  }

  const moveTo = (studentId: string, team: Team) =>
    run(() => callApi("teacher.team.update", { classId: cls.id, teamId: team.id, memberIds: [...team.memberIds.filter((id) => id !== studentId), studentId] }));

  const removeFrom = (studentId: string, team: Team) =>
    run(() => callApi("teacher.team.update", { classId: cls.id, teamId: team.id, memberIds: team.memberIds.filter((id) => id !== studentId) }));

  function memberMenu(studentId: string, current: Team | null): MenuEntry[] {
    const name = byId.get(studentId)?.firstName ?? "";
    return [
      ...cls.teams.filter((t) => t.id !== current?.id).map((t) => ({ label: `Déplacer vers ${t.name}`, icon: "shuffle" as const, onSelect: () => void moveTo(studentId, t) })),
      ...(current
        ? [
            { kind: "sep" as const },
            ...(current.captainId !== studentId
              ? [{ label: `Nommer ${name} capitaine`, icon: "crown" as const, onSelect: () => void run(() => callApi("teacher.team.update", { classId: cls.id, teamId: current.id, captainId: studentId }), `${name} est capitaine de ${current.name}`) }]
              : []),
            { label: "Retirer de l'équipe", icon: "close" as const, onSelect: () => void removeFrom(studentId, current) },
          ]
        : []),
    ];
  }

  function member(studentId: string, team: Team | null) {
    const s = byId.get(studentId);
    if (!s) return null;
    return (
      <li
        key={studentId}
        className="member"
        draggable="true"
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", studentId);
          e.dataTransfer.effectAllowed = "move";
          setDragging(studentId);
        }}
        onDragEnd={() => {
          setDragging(null);
          setOver(null);
        }}
        style={{ opacity: dragging === studentId ? 0.5 : 1 }}
      >
        <Icon name="grip" size={14} style={{ color: "#9AA5A5" }} />
        <Avatar name={s.firstName} tone={s.tone} size={26} />
        <span className="grow">{s.firstName}</span>
        {team?.captainId === studentId && <Icon name="crown" size={14} style={{ color: "var(--crown)" }} label="Capitaine" />}
        <Menu label={`Actions pour ${s.firstName}`} triggerClassName="ibtn" entries={memberMenu(studentId, team)} trigger={<Icon name="dots" size={14} />} />
      </li>
    );
  }

  return (
    <div className="split" style={{ gridTemplateColumns: "1fr 290px" }}>
      <div className="col gap-12 min0">
        <div className="row between wrap gap-12">
          <div>
            <h2 className="fw6" style={{ fontSize: 15 }}>
              Équipes permanentes
            </h2>
            <span className="t12 muted">
              Pour les quiz et devoirs en équipe. <Icon name="crown" size={12} style={{ color: "var(--crown)" }} /> = capitaine de départ. Glissez un élève
              d'une équipe à l'autre.
            </span>
          </div>
          <div className="row gap-8">
            <AsyncButton
              className="wbtn sm"
              onClick={async () => {
                if (cls.teams.length && !(await confirmAction({ title: "Répartir au hasard ?", message: "Les équipes actuelles seront mélangées et de nouveaux capitaines tirés au sort.", confirmLabel: "Répartir" }))) return;
                await callApi("teacher.teams.shuffle", { classId: cls.id });
                toast.success("Équipes réparties au hasard");
                onChanged();
              }}
            >
              <Icon name="shuffle" size={16} />
              Répartir au hasard
            </AsyncButton>
            <button type="button" className="wbtn soft sm" onClick={() => setNaming({ team: null })} disabled={cls.teams.length >= 8}>
              <Icon name="plus" size={16} />
              Nouvelle équipe
            </button>
          </div>
        </div>

        {cls.teams.length === 0 ? (
          <div className="wcard">
            <Empty icon="users" title="Aucune équipe">
              Créez des équipes ou répartissez la classe au hasard.
            </Empty>
          </div>
        ) : (
          <div className="cards-4">
            {cls.teams.map((t) => (
              <section
                key={t.id}
                className={`wcard tight team-col ${over === t.id ? "drop-target" : ""}`}
                style={{ borderTop: `4px solid ${CLASS_HEX[t.color] ?? "var(--teal-500)"}` }}
                aria-label={`Équipe ${t.name}`}
                onDragOver={(e) => {
                  if (!dragging) return;
                  e.preventDefault();
                  setOver(t.id);
                }}
                onDragLeave={() => setOver((o) => (o === t.id ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/plain");
                  setOver(null);
                  if (id && !t.memberIds.includes(id)) void moveTo(id, t);
                }}
              >
                <div className="row between">
                  <div className="min0">
                    <b className="fw6 nw ell" style={{ display: "block" }}>
                      {t.name}
                    </b>
                    <span className="t11 muted">{plural(t.memberIds.length, "élève")}</span>
                  </div>
                  <Menu
                    label={`Actions pour l'équipe ${t.name}`}
                    entries={[
                      { label: "Renommer", icon: "edit", onSelect: () => setNaming({ team: t }) },
                      {
                        label: "Supprimer l'équipe",
                        icon: "trash",
                        danger: true,
                        onSelect: () =>
                          void confirmAction({ title: `Supprimer ${t.name} ?`, message: "Ses élèves restent dans la classe, sans équipe.", confirmLabel: "Supprimer", danger: true }).then((ok) => {
                            if (ok) void run(() => callApi("teacher.team.delete", { classId: cls.id, teamId: t.id }), "Équipe supprimée");
                          }),
                      },
                    ]}
                  />
                </div>
                <ul className="col gap-8 mt-12" style={{ minHeight: 40 }}>
                  {t.memberIds.map((id) => member(id, t))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {unassigned.length > 0 && cls.teams.length > 0 && (
          <div className="wcard tight">
            <div className="t12 muted" style={{ marginBottom: 8 }}>
              Sans équipe · {unassigned.length}
            </div>
            <ul className="row gap-8 wrap">{unassigned.map((s) => member(s.id, null))}</ul>
          </div>
        )}

        <div className="row between wrap gap-12" style={{ marginTop: 4 }}>
          <div>
            <h2 className="fw6" style={{ fontSize: 15 }}>
              Groupes de travail
            </h2>
            <span className="t12 muted">Pour donner un exercice à une partie de la classe.</span>
          </div>
          <button type="button" className="wbtn soft sm" onClick={() => setGrouping(true)}>
            <Icon name="plus" size={16} />
            Nouveau groupe
          </button>
        </div>
        <div className="grid2" style={{ gap: 14 }}>
          {cls.groups.map((g) => (
            <GroupCard key={g.id} group={g} cls={cls} onDelete={() => void run(() => callApi("teacher.group.delete", { classId: cls.id, groupId: g.id }), "Groupe supprimé")} />
          ))}
          {cls.groups.length === 0 && <span className="t12 muted">Aucun groupe. Créez-en un, ou depuis les statistiques (« élèves à revoir »).</span>}
        </div>
      </div>

      <div className="col gap-12 min0">
        <ClassSettingsCard cls={cls} onChanged={onChanged} compact />
        <AnnouncementComposer cls={cls} onPublished={onChanged} />
      </div>

      {naming && (
        <TeamNameModal
          team={naming.team}
          onClose={() => setNaming(null)}
          onSave={async (name) => {
            if (naming.team) await callApi("teacher.team.update", { classId: cls.id, teamId: naming.team.id, name });
            else await callApi("teacher.team.create", { classId: cls.id, name });
            setNaming(null);
            onChanged();
          }}
        />
      )}
      {grouping && (
        <GroupModal
          cls={cls}
          onClose={() => setGrouping(false)}
          onSave={async (name, memberIds) => {
            await callApi("teacher.group.create", { classId: cls.id, name, memberIds, origin: null });
            setGrouping(false);
            toast.success("Groupe créé");
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function GroupCard({ group, cls, onDelete }: { group: Group; cls: ClassDetail; onDelete: () => void }) {
  const members = group.memberIds.map((id) => cls.students.find((s) => s.id === id)).filter((s) => s !== undefined);
  return (
    <div className="wcard tight">
      <div className="row between gap-8">
        <b className="fw5 t13">{group.name}</b>
        <div className="row gap-4">
          <Tag tone={group.severity}>{plural(members.length, "élève")}</Tag>
          <Menu label={`Actions pour le groupe ${group.name}`} entries={[{ label: "Supprimer le groupe", icon: "trash", danger: true, onSelect: onDelete }]} />
        </div>
      </div>
      <div className="row mt-12 wrap gap-8">
        <span className="stack" title={members.map((m) => m.firstName).join(", ")}>
          {members.slice(0, 8).map((m) => (
            <Avatar key={m.id} name={m.firstName} tone={m.tone} size={30} />
          ))}
        </span>
        {group.origin && <span className="t12 muted">{group.origin}</span>}
      </div>
    </div>
  );
}

function TeamNameModal({ team, onClose, onSave }: { team: Team | null; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(team?.name ?? "");
  return (
    <Modal
      title={team ? "Renommer l'équipe" : "Nouvelle équipe"}
      onClose={onClose}
      width={420}
      footer={
        <>
          <button type="button" className="wbtn" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn pri" disabled={name.trim().length < 2} onClick={() => onSave(name.trim())}>
            Enregistrer
          </AsyncButton>
        </>
      }
    >
      <TextField label="Nom de l'équipe" value={name} onChange={setName} maxLength={40} placeholder="Les Triolets" />
    </Modal>
  );
}

function GroupModal({ cls, onClose, onSave }: { cls: ClassDetail; onClose: () => void; onSave: (name: string, ids: string[]) => Promise<void> }) {
  const [name, setName] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  return (
    <Modal
      title="Nouveau groupe de travail"
      onClose={onClose}
      width={520}
      footer={
        <>
          <button type="button" className="wbtn" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn pri" disabled={name.trim().length < 2 || ids.length === 0} onClick={() => onSave(name.trim(), ids)}>
            Créer le groupe
          </AsyncButton>
        </>
      }
    >
      <TextField label="Nom du groupe" value={name} onChange={setName} maxLength={60} placeholder="Clé de fa à revoir" />
      <fieldset className="field">
        <legend className="label">Élèves · {ids.length} sélectionné(s)</legend>
        <div className="grid3 mt-8" style={{ gap: 8 }}>
          {cls.students.map((s) => (
            <Checkbox key={s.id} checked={ids.includes(s.id)} onChange={(v) => setIds((cur) => (v ? [...cur, s.id] : cur.filter((x) => x !== s.id)))}>
              {s.firstName}
            </Checkbox>
          ))}
        </div>
      </fieldset>
    </Modal>
  );
}
