import { useState } from "react";
import { TeacherInviteSchema, type TeacherAccount } from "../../../services/api/contracts/admin";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { SelectField, TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Menu, type MenuEntry } from "../../../ui/components/Menu";
import { Modal } from "../../../ui/components/Modal";
import { Avatar, Card, ErrorState, Note, Skeleton, Tag, type TagTone } from "../../../ui/components/primitives";
import { since } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";

const STATUS: Record<TeacherAccount["status"], { label: string; tone: TagTone }> = {
  active: { label: "Actif", tone: "ok" },
  invited: { label: "Invité", tone: "info" },
  suspended: { label: "Suspendu", tone: "err" },
  deleted: { label: "Supprimé", tone: "grey" },
};
const SCHOOLS = ["École de musique des Tilleuls", "Conservatoire municipal", "MusiKids · équipe pédagogique"];

/** 12.1 Comptes enseignants : invitation, suspension, réinitialisation 2FA, suppression avec transfert des classes. */
export default function TeachersPage() {
  const query = useQuery("admin.teachers", {});
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState<TeacherAccount | null>(null);
  const teachers = query.data ?? [];
  const q = search.trim().toLowerCase();
  const rows = q ? teachers.filter((t) => t.name.toLowerCase().includes(q) || t.email.includes(q) || t.school.toLowerCase().includes(q)) : teachers;

  const replace = (t: TeacherAccount) => query.setData(t.status === "deleted" ? teachers.filter((x) => x.id !== t.id) : teachers.map((x) => (x.id === t.id ? t : x)));

  async function patch(t: TeacherAccount, action: "suspend" | "reactivate" | "resend" | "reset2fa") {
    const prompts = {
      suspend: { title: `Suspendre ${t.name} ?`, message: "La connexion est bloquée et les sessions ouvertes sont fermées. Rien n'est effacé.", confirmLabel: "Suspendre", danger: true },
      reset2fa: { title: `Réinitialiser la double authentification de ${t.name} ?`, message: "Ses sessions sont fermées ; il devra configurer une nouvelle application d'authentification à la prochaine connexion.", confirmLabel: "Réinitialiser", danger: true },
    } as const;
    if ((action === "suspend" || action === "reset2fa") && !(await confirmAction(prompts[action]))) return;
    try {
      replace(await callApi("admin.teacher.update", { teacherId: t.id, action }));
      toast.success({ suspend: "Compte suspendu", reactivate: "Compte réactivé", resend: "Invitation renvoyée (lien valable 72 h)", reset2fa: "Double authentification réinitialisée" }[action]);
    } catch (e) {
      toast.error(e);
    }
  }

  const entries = (t: TeacherAccount): MenuEntry[] => [
    ...(t.status === "invited" ? [{ label: "Renvoyer l'invitation", icon: "mail" as const, onSelect: () => void patch(t, "resend") }] : []),
    ...(t.status === "suspended" ? [{ label: "Réactiver", icon: "check" as const, onSelect: () => void patch(t, "reactivate") }] : [{ label: "Suspendre", icon: "lock" as const, onSelect: () => void patch(t, "suspend"), disabled: t.status === "invited" }]),
    { label: "Réinitialiser la 2FA", icon: "shield", onSelect: () => void patch(t, "reset2fa"), disabled: !t.twoFactor },
    { kind: "sep" },
    { label: "Supprimer le compte…", icon: "trash", danger: true, onSelect: () => setDeleting(t) },
  ];

  return (
    <Page
      title="Enseignants"
      actions={<TextField label={<span className="sr-only">Chercher un enseignant</span>} value={search} onChange={setSearch} icon="search" pill placeholder="Chercher un enseignant" maxLength={60} className="w-240" />}
    >
      {query.error ? <ErrorState message="Impossible de charger les comptes." onRetry={() => void query.reload()} /> : null}
      <div className="side-layout">
        <div className="wcard flush min0">
          {!query.data ? (
            <Skeleton height={320} />
          ) : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Enseignant</th>
                    <th>Classes</th>
                    <th>Élèves</th>
                    <th>2FA</th>
                    <th className="hide-tablet">Connexion</th>
                    <th>Statut</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <div className="who">
                          <Avatar name={t.name} tone={t.tone} size={32} />
                          <div className="min0">
                            <b>{t.name}</b>
                            <span className="ell">{t.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>{t.classes}</td>
                      <td>{t.students}</td>
                      <td>{t.twoFactor ? <Icon name="shield" size={18} style={{ color: "var(--success)" }} label="Double authentification active" /> : <span className="muted2" aria-label="Sans double authentification">—</span>}</td>
                      <td className="t12 nw hide-tablet">{t.lastLogin ? since(t.lastLogin) : "—"}</td>
                      <td>
                        <Tag tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Tag>
                      </td>
                      <td>
                        <Menu label={`Actions pour ${t.name}`} trigger={<Icon name="dots" size={18} />} entries={entries(t)} />
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="muted center" style={{ padding: 24 }}>
                        Aucun enseignant ne correspond à « {search} ».
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="col gap-16">
          <InviteCard onInvited={(t) => query.setData([...teachers, t])} />
          <Note tone="sand" icon="info">
            <b>Suspendre</b> bloque la connexion sans rien effacer. <b>Supprimer</b> transfère les classes à un co-enseignant, ou les archive ; les comptes des élèves ne sont jamais supprimés.
          </Note>
        </div>
      </div>
      {deleting && (
        <DeleteModal
          teacher={deleting}
          candidates={teachers.filter((t) => t.status === "active" && t.id !== deleting.id)}
          onClose={() => setDeleting(null)}
          onDeleted={(t) => {
            replace(t);
            setDeleting(null);
          }}
        />
      )}
    </Page>
  );
}

function InviteCard({ onInvited }: { onInvited: (t: TeacherAccount) => void }) {
  const [form, setForm] = useState({ name: "", email: "", school: SCHOOLS[0] ?? "" });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function invite() {
    const parsed = TeacherInviteSchema.safeParse({ name: form.name, email: form.email.trim(), school: form.school });
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "name" || key === "email" || key === "school") next[key] ??= key === "email" ? "Adresse e-mail invalide" : issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    onInvited(await callApi("admin.teacher.invite", parsed.data));
    setForm((f) => ({ ...f, name: "", email: "" }));
    toast.success(`Invitation envoyée à ${parsed.data.email} (lien valable 72 h)`);
  }

  return (
    <Card title="Inviter un enseignant">
      <div className="col gap-12">
        <TextField label="Nom" value={form.name} onChange={(v) => set("name", v)} placeholder="Prénom Nom" maxLength={80} autoComplete="off" error={errors.name} />
        <TextField label="Adresse e-mail" type="email" value={form.email} onChange={(v) => set("email", v)} icon="mail" placeholder="adresse professionnelle" maxLength={254} autoComplete="off" error={errors.email} />
        <SelectField label="Établissement" value={form.school} onChange={(v) => set("school", v)} options={SCHOOLS.map((s) => ({ value: s, label: s }))} />
        <AsyncButton className="wbtn pri" onClick={invite}>
          <Icon name="mail" size={16} />
          Envoyer l'invitation
        </AsyncButton>
      </div>
    </Card>
  );
}

function DeleteModal({ teacher, candidates, onClose, onDeleted }: { teacher: TeacherAccount; candidates: TeacherAccount[]; onClose: () => void; onDeleted: (t: TeacherAccount) => void }) {
  const [transferTo, setTransferTo] = useState(candidates[0]?.id ?? "archive");
  const [confirm, setConfirm] = useState("");
  const ok = confirm.trim().toLowerCase() === teacher.name.toLowerCase();
  async function remove() {
    const t = await callApi("admin.teacher.update", { teacherId: teacher.id, action: "delete", transferTo: transferTo === "archive" ? null : transferTo });
    onDeleted(t);
    toast.success(`Compte de ${teacher.name} supprimé`);
  }
  return (
    <Modal
      title={`Supprimer le compte de ${teacher.name}`}
      subtitle={teacher.email}
      onClose={onClose}
      width={480}
      footer={
        <>
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn danger fill" onClick={remove} disabled={!ok}>
            Supprimer définitivement
          </AsyncButton>
        </>
      }
    >
      <div className="col gap-12">
        {teacher.classes > 0 ? (
          <SelectField
            label={`Ses ${String(teacher.classes)} classe(s) et leurs élèves`}
            value={transferTo}
            onChange={setTransferTo}
            options={[...candidates.map((c) => ({ value: c.id, label: `Transférer à ${c.name}` })), { value: "archive", label: "Archiver les classes" }]}
          />
        ) : (
          <Note tone="mint" icon="info">
            Aucune classe à transférer.
          </Note>
        )}
        <Note tone="pink" icon="alert">
          Les comptes des élèves ne sont jamais supprimés. Les sessions de l'enseignant sont fermées immédiatement.
        </Note>
        <TextField label={`Tapez « ${teacher.name} » pour confirmer`} value={confirm} onChange={setConfirm} autoComplete="off" data-autofocus />
      </div>
    </Modal>
  );
}
