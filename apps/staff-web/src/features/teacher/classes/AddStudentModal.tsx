import { useState } from "react";
import { isApiError, errorMessage } from "../../../services/api";
import type { ClassDetail, StudentLookup } from "../../../services/api/contracts/classes";
import { api } from "../../../services/api";
import { callApi } from "../../../services/useApi";
import { toast } from "../../../ui/components/feedback";
import { TextArea } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Modal } from "../../../ui/components/Modal";
import { Avatar, Note, Tag, Toggle } from "../../../ui/components/primitives";
import { fmt, INSTRUMENT_LABELS, LEVEL_LABELS } from "../../../ui/format";
import { refreshShell } from "../../../ui/layout/StaffShell";

const CODE = /^[A-Z]{3}-\d{4}$/;

/** Normalise la saisie : « lea4821 » → « LEA-4821 ». */
function normalizeCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const letters = clean.slice(0, 3).replace(/[^A-Z]/g, "");
  const digits = clean.slice(letters.length).replace(/\D/g, "").slice(0, 4);
  return letters.length === 3 ? `${letters}-${digits}` : letters;
}

type Lookup = { status: "idle" } | { status: "loading" } | { status: "found"; data: StudentLookup } | { status: "error"; message: string };

/** 7.5 Ajouter un élève avec son code, après vérification de la validation parentale. */
export function AddStudentModal({ cls, onClose, onAdded }: { cls: ClassDetail; onClose: () => void; onAdded: () => void }) {
  const [code, setCode] = useState("");
  const [lookup, setLookup] = useState<Lookup>({ status: "idle" });
  const [notifyParent, setNotifyParent] = useState(true);
  const [bulk, setBulk] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkResults, setBulkResults] = useState<{ code: string; ok: boolean; message: string }[]>([]);
  const [busy, setBusy] = useState(false);

  async function check(value: string) {
    if (!CODE.test(value)) return;
    setLookup({ status: "loading" });
    try {
      setLookup({ status: "found", data: await callApi("teacher.student.lookup", { classId: cls.id, code: value }) });
    } catch (e) {
      setLookup({
        status: "error",
        message: isApiError(e, "not_found") ? "Aucun élève ne correspond à ce code. Vérifiez-le avec l'enfant." : isApiError(e, "rate_limited") ? "Trop de recherches : réessayez dans quelques minutes." : errorMessage(e),
      });
    }
  }

  async function add() {
    setBusy(true);
    try {
      const student = await callApi("teacher.student.add", { classId: cls.id, code, notifyParent });
      toast.success(`${student.firstName} a rejoint ${cls.name}`);
      onAdded();
      refreshShell();
      setCode("");
      setLookup({ status: "idle" });
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  async function addBulk() {
    const codes = [...new Set(bulkText.toUpperCase().match(/[A-Z]{3}-?\d{4}/g)?.map(normalizeCode) ?? [])].slice(0, 40);
    if (!codes.length) return;
    setBusy(true);
    const results: typeof bulkResults = [];
    for (const c of codes) {
      try {
        const s = await callApi("teacher.student.add", { classId: cls.id, code: c, notifyParent });
        results.push({ code: c, ok: true, message: `${s.firstName} ajouté·e` });
      } catch (e) {
        results.push({ code: c, ok: false, message: isApiError(e, "not_found") ? "Code inconnu" : errorMessage(e) });
      }
      setBulkResults([...results]);
    }
    setBusy(false);
    if (results.some((r) => r.ok)) {
      onAdded();
      refreshShell();
    }
  }

  const found = lookup.status === "found" ? lookup.data : null;
  const blocked = found ? !found.parentValidated || found.alreadyInClass : true;

  return (
    <Modal
      title={`Ajouter un élève à ${cls.name}`}
      onClose={onClose}
      width={560}
      footer={
        <>
          <button type="button" className="wbtn" onClick={onClose}>
            {bulkResults.length ? "Fermer" : "Annuler"}
          </button>
          {bulk ? (
            <button type="button" className="wbtn pri" disabled={busy || !bulkText.trim()} onClick={() => void addBulk()}>
              <Icon name="user-plus" size={16} />
              Ajouter ces élèves
            </button>
          ) : (
            <button type="button" className="wbtn pri" disabled={busy || blocked} onClick={() => void add()}>
              <Icon name="user-plus" size={16} />
              {found && !blocked ? `Ajouter ${found.firstName} à la classe` : "Ajouter à la classe"}
            </button>
          )}
        </>
      }
    >
      <p className="t13 muted" style={{ lineHeight: 1.55 }}>
        Demandez à l'enfant son <b>code élève</b>. Il le reçoit à la fin de son inscription dans l'application et le retrouve dans l'onglet Classes.
      </p>

      {!bulk ? (
        <>
          <div className="col gap-8" style={{ alignItems: "center" }}>
            <label htmlFor="student-code" className="visually-hidden">
              Code élève
            </label>
            <input
              id="student-code"
              className="mono"
              value={code}
              placeholder="ABC-1234"
              autoComplete="off"
              spellCheck={false}
              inputMode="text"
              maxLength={8}
              data-autofocus
              aria-describedby="code-help"
              aria-invalid={lookup.status === "error" ? true : undefined}
              style={{ font: "600 30px/1 var(--font-mono)", letterSpacing: "0.18em", textAlign: "center", width: 280, height: 60, border: "1.5px solid var(--ink-300)", borderRadius: 14, background: CODE.test(code) ? "var(--mint-100)" : "#fff" }}
              onChange={(e) => {
                const next = normalizeCode(e.target.value);
                setCode(next);
                if (CODE.test(next)) void check(next);
                else setLookup({ status: "idle" });
              }}
            />
            <span id="code-help" className="t11 muted">
              3 lettres, un tiret, 4 chiffres
            </span>
          </div>

          {lookup.status === "loading" && <div className="skeleton" style={{ height: 96 }} aria-busy="true" />}
          {lookup.status === "error" && (
            <div className="note pink" role="alert">
              <Icon name="alert" size={16} />
              <span>{lookup.message}</span>
            </div>
          )}
          {found && (
            <div className="wcard row gap-16" style={{ background: "var(--mint-100)", borderColor: "var(--mint-300)" }} aria-live="polite">
              <Avatar name={found.firstName} tone={found.tone} size={52} />
              <div className="col gap-4 grow min0">
                <b className="fw6" style={{ fontSize: 16 }}>
                  {found.firstName} · {found.age} ans
                </b>
                <span className="t12 muted">
                  {found.instrument === "none" ? "Formation musicale" : INSTRUMENT_LABELS[found.instrument]} · niveau {LEVEL_LABELS[found.level]} · inscrit·e le {fmt.dayMonth(found.registeredAt)}
                </span>
                <div className="row gap-8 mt-8 wrap">
                  {found.parentValidated ? (
                    <Tag tone="ok" icon="check">
                      Compte validé par un parent
                    </Tag>
                  ) : (
                    <Tag tone="warn" icon="clock">
                      En attente de validation parentale
                    </Tag>
                  )}
                  {found.alreadyInClass ? (
                    <Tag tone="info">Déjà dans cette classe</Tag>
                  ) : (
                    <Tag tone="grey">{found.otherClasses ? `Dans ${String(found.otherClasses)} autre(s) classe(s)` : "Dans aucune autre classe"}</Tag>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <TextArea label="Codes élèves (un par ligne, ou séparés par des espaces)" value={bulkText} onChange={setBulkText} code rows={5} maxLength={600} placeholder={"LEA-4821\nNOA-3157"} />
          {bulkResults.length > 0 && (
            <ul className="col gap-4" aria-live="polite">
              {bulkResults.map((r) => (
                <li key={r.code} className="row gap-8 t12">
                  <Icon name={r.ok ? "check" : "alert"} size={14} style={{ color: r.ok ? "var(--success)" : "var(--error)" }} />
                  <span className="mono">{r.code}</span>
                  <span className={r.ok ? "" : "red"}>{r.message}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className="row between t13 wrap gap-8">
        <span className="row gap-8">
          <Toggle checked={notifyParent} onChange={setNotifyParent} label="Prévenir le parent par e-mail" />
          Prévenir le parent par e-mail
        </span>
        <button type="button" className="link" onClick={() => setBulk((b) => !b)}>
          {bulk ? "Ajouter un seul code" : "Ajouter plusieurs codes d'un coup"}
        </button>
      </div>
      <Note icon="info">
        Vous ne voyez que le prénom, l'âge et l'instrument. Si le code est inconnu, ou si le parent n'a pas encore validé le compte, l'ajout est impossible.
      </Note>
      {api.demo && !bulk && (
        <div className="t11 muted">
          Démonstration : essayez{" "}
          {api.demo.studentCodes.map((s, i) => (
            <span key={s.code}>
              {i > 0 && " ou "}
              <button
                type="button"
                className="link mono"
                style={{ fontSize: 11 }}
                title={s.label}
                onClick={() => {
                  setCode(s.code);
                  void check(s.code);
                }}
              >
                {s.code}
              </button>
            </span>
          ))}
          .
        </div>
      )}
    </Modal>
  );
}
