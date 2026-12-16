import { useState } from "react";
import type { ClassDetail } from "../../../services/api/contracts/classes";
import { callApi } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { Icon } from "../../../ui/components/Icon";
import { Card, Empty, Tag, Toggle } from "../../../ui/components/primitives";
import { fmt } from "../../../ui/format";

const MAX = 500;

/** Rédaction d'une annonce, affichée aux élèves dans l'onglet Classes. */
export function AnnouncementComposer({ cls, onPublished }: { cls: ClassDetail; onPublished: () => void }) {
  const [text, setText] = useState("");
  const [emailParents, setEmailParents] = useState(true);
  return (
    <Card title="Nouvelle annonce" actions={<Icon name="megaphone" size={18} style={{ color: "var(--teal-600)" }} />}>
      <label htmlFor={`announce-${cls.id}`} className="visually-hidden">
        Texte de l'annonce
      </label>
      <textarea
        id={`announce-${cls.id}`}
        className="area"
        value={text}
        maxLength={MAX}
        rows={3}
        placeholder="Pas de cours jeudi 15 : le quiz se fera à la maison, en devoir !"
        onChange={(e) => setText(e.target.value)}
      />
      <div className="row between mt-12 t12 wrap gap-8">
        <span className="row gap-8">
          <Toggle checked={emailParents} onChange={setEmailParents} label="Aussi par e-mail aux parents" />
          Aussi par e-mail aux parents
        </span>
        <AsyncButton
          className="wbtn pri sm"
          disabled={text.trim().length < 3}
          onClick={async () => {
            await callApi("teacher.announcement.create", { classId: cls.id, text: text.trim(), emailParents });
            setText("");
            toast.success(emailParents ? "Annonce publiée et envoyée aux parents" : "Annonce publiée");
            onPublished();
          }}
        >
          Publier
        </AsyncButton>
      </div>
    </Card>
  );
}

export function AnnouncementsTab({ cls, onChanged }: { cls: ClassDetail; onChanged: () => void }) {
  return (
    <div className="split" style={{ gridTemplateColumns: "1fr 340px" }}>
      <Card title="Annonces publiées" subtitle="Les élèves les voient dans l'onglet Classes de l'application.">
        {cls.announcements.length === 0 ? (
          <Empty icon="megaphone" title="Aucune annonce" />
        ) : (
          cls.announcements.map((a) => (
            <div key={a.id} className="list-row top">
              <span className="arch a-mint" style={{ width: 36, height: 36, display: "grid", placeItems: "center" }}>
                <Icon name="megaphone" size={16} style={{ color: "var(--teal-700)" }} />
              </span>
              <div className="meta">
                <b style={{ whiteSpace: "pre-wrap" }}>{a.text}</b>
                <span className="row gap-8 mt-4">
                  {fmt.dateTime(a.createdAt)}
                  {a.emailParents && <Tag tone="info" icon="mail">Envoyée aux parents</Tag>}
                </span>
              </div>
            </div>
          ))
        )}
      </Card>
      <AnnouncementComposer cls={cls} onPublished={onChanged} />
    </div>
  );
}
