import { useState } from "react";
import type { ClassDetail } from "../../../services/api/contracts/classes";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Modal } from "../../../ui/components/Modal";
import { Card, Empty, Note, SwitchRow, Tag } from "../../../ui/components/primitives";
import { fmt, INSTRUMENT_LABELS, LEVEL_LABELS } from "../../../ui/format";
import { refreshShell } from "../../../ui/layout/StaffShell";

/** Réglages pédagogiques : classement et niveau de communication des salons d'équipe. */
export function ClassSettingsCard({ cls, onChanged, compact = false }: { cls: ClassDetail; onChanged: () => void; compact?: boolean }) {
  const [log, setLog] = useState(false);
  const patch = async (input: { ranking?: boolean; chatMode?: "reactions" | "text" }) => {
    try {
      await callApi("teacher.class.update", { classId: cls.id, ...input });
      onChanged();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Card title="Réglages de la classe">
      <div className="col gap-16 t13">
        <SwitchRow checked={cls.ranking} onChange={(v) => void patch({ ranking: v })} hint="Certains enfants vivent mal la compétition.">
          Classement dans la classe
        </SwitchRow>
        <div className="sep" />
        <fieldset>
          <legend className="fw5">Communication dans les salons d'équipe</legend>
          <div className="col gap-8 mt-8">
            <label className="opt compact">
              <input type="radio" className="radio" name={`chat-${cls.id}`} checked={cls.chatMode === "reactions"} onChange={() => void patch({ chatMode: "reactions" })} />
              <div>
                <b>Réactions prédéfinies</b>
                <span>« Je pense que c'est ça ! », émojis · moins de 10 ans</span>
              </div>
            </label>
            <label className="opt compact">
              <input type="radio" className="radio" name={`chat-${cls.id}`} checked={cls.chatMode === "text"} onChange={() => void patch({ chatMode: "text" })} />
              <div>
                <b>Texte court modéré</b>
                <span>80 caractères, filtre de mots · 10 ans et plus</span>
              </div>
            </label>
          </div>
          <div className="row between mt-8 t12 wrap gap-8">
            <button type="button" className="link" onClick={() => setLog(true)}>
              Lire l'historique des salons
            </button>
            <span className="muted2">Journal conservé 30 jours</span>
          </div>
        </fieldset>
        {!compact && (
          <Note tone="mint" icon="shield">
            Les messages sont filtrés automatiquement (mots inappropriés, coordonnées). Les élèves ne peuvent pas s'écrire en privé.
          </Note>
        )}
      </div>
      {log && <ChatLogModal classId={cls.id} className={cls.name} onClose={() => setLog(false)} />}
    </Card>
  );
}

function ChatLogModal({ classId, className, onClose }: { classId: string; className: string; onClose: () => void }) {
  const { data } = useQuery("teacher.chatLog", { classId });
  return (
    <Modal title={`Salons d'équipe · ${className}`} subtitle="30 derniers jours, lecture seule" onClose={onClose} width={600}>
      {!data ? (
        <div className="skeleton" style={{ height: 160 }} />
      ) : data.length === 0 ? (
        <Empty icon="info" title="Aucun message sur les 30 derniers jours" />
      ) : (
        <ul className="col gap-8">
          {data.map((m, i) => (
            <li key={i} className="row gap-12 top t13" style={{ padding: "8px 10px", borderRadius: 10, background: m.filtered ? "#fdecec" : "var(--ink-100)" }}>
              <span className="t11 muted nw" style={{ width: 92 }}>
                {fmt.dateTime(m.at)}
              </span>
              <Tag tone="grey">{m.team}</Tag>
              <span className="grow">
                <b className="fw5">{m.author} : </b>
                {m.filtered ? <i className="muted">message masqué par le filtre</i> : m.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** Onglet Réglages : identité de la classe et réglages pédagogiques. */
export function SettingsTab({ cls, onChanged }: { cls: ClassDetail; onChanged: () => void }) {
  const [name, setName] = useState(cls.name);
  const [schedule, setSchedule] = useState(cls.schedule);
  const dirty = name !== cls.name || schedule !== cls.schedule;
  return (
    <div className="grid2">
      <Card title="Classe">
        <div className="col gap-12">
          <TextField label="Nom de la classe" value={name} onChange={setName} maxLength={60} />
          <TextField label="Horaire du cours (affiché aux élèves)" icon="calendar" value={schedule} onChange={setSchedule} maxLength={60} />
          <div className="row gap-8 wrap t12 muted">
            <Tag tone="grey">{LEVEL_LABELS[cls.level]}</Tag>
            <Tag tone="grey">{cls.instrument === "none" ? "Formation musicale" : INSTRUMENT_LABELS[cls.instrument]}</Tag>
            <Tag tone="grey">{cls.year}</Tag>
            {cls.coTeacher && <Tag tone="grey">Co-enseignant·e : {cls.coTeacher}</Tag>}
          </div>
          <div className="row end">
            <AsyncButton
              className="wbtn pri"
              disabled={!dirty || name.trim().length < 2 || schedule.trim().length < 2}
              onClick={async () => {
                await callApi("teacher.class.update", { classId: cls.id, name: name.trim(), schedule: schedule.trim() });
                toast.success("Classe enregistrée");
                onChanged();
                refreshShell();
              }}
            >
              <Icon name="check" size={16} />
              Enregistrer
            </AsyncButton>
          </div>
        </div>
      </Card>
      <ClassSettingsCard cls={cls} onChanged={onChanged} />
    </div>
  );
}
