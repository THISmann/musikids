import { useRef, useState } from "react";
import { useSearchParams } from "react-router";
import type { Instrument } from "../../../services/api/contracts/admin";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { TextField } from "../../../ui/components/fields";
import { Arch, Icon } from "../../../ui/components/Icon";
import { Modal } from "../../../ui/components/Modal";
import { Card, ErrorState, Note, PageSkeleton, SwitchRow, Tag, Toggle } from "../../../ui/components/primitives";
import { Page } from "../../../ui/layout/StaffShell";

const MAX_UPLOAD_MB = 200;

/** 12.2 Instruments et banques de sons : transposition, doigtés, registres hors ligne, téléversement. */
export default function InstrumentsPage() {
  const query = useQuery("admin.instruments", {});
  const [params, setParams] = useSearchParams();
  const [uploading, setUploading] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  if (query.error) return <Page title="Instruments et sons"><ErrorState message="Impossible de charger les instruments." onRetry={() => void query.reload()} /></Page>;
  if (!query.data) return <Page title="Instruments et sons"><PageSkeleton /></Page>;
  const instruments = query.data;
  const current = instruments.find((i) => i.id === params.get("instrument")) ?? instruments.find((i) => i.transposition !== "—") ?? instruments[0];
  if (!current) return <Page title="Instruments et sons"><Note>Aucun instrument.</Note></Page>;
  const instrumentId = current.id;

  const replace = (next: Instrument) => query.setData(instruments.map((i) => (i.id === next.id ? next : i)));

  async function update(patch: { transposedDisplay?: boolean; offline?: { register: string; value: boolean } }) {
    try {
      replace(await callApi("admin.instrument.update", { instrumentId, ...patch }));
      toast.success("Instrument mis à jour");
    } catch (e) {
      toast.error(e);
    }
  }

  function pickFile(file: File | undefined) {
    if (!file) return;
    if (!/\.wav$/i.test(file.name) && file.type !== "audio/wav" && file.type !== "audio/x-wav") {
      toast.error("Déposez des fichiers WAV");
      return;
    }
    if (file.size > MAX_UPLOAD_MB * 1_000_000) {
      toast.error(`Fichier trop volumineux (${String(MAX_UPLOAD_MB)} Mo au maximum)`);
      return;
    }
    setUploading(file);
  }

  return (
    <Page title="Instruments et sons">
      <div className="instrument-grid" role="tablist" aria-label="Instruments">
        {instruments.map((i) => (
          <button
            key={i.id}
            type="button"
            role="tab"
            aria-selected={i.id === current.id}
            className={`wcard col gap-8 instrument-card ${i.id === current.id ? "on" : ""}`}
            onClick={() => setParams({ instrument: i.id }, { replace: true })}
          >
            <Arch illustration={i.illustration === "mascot" ? "mascot" : i.illustration.replace("ill-", "")} tone={i.tone} width={64} height={76} />
            <b className="fw5 t13">{i.name}</b>
            <span className="t11 muted center">{i.subtitle}</span>
          </button>
        ))}
      </div>
      <div className="side-layout wide-side" role="tabpanel">
        <Card
          title={`Banque d'échantillons · ${current.name.toLowerCase()}`}
          actions={
            <button type="button" className="wbtn soft sm" onClick={() => fileInput.current?.click()}>
              <Icon name="upload" size={16} />
              Téléverser
            </button>
          }
        >
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Registre</th>
                  <th>Son réel</th>
                  <th>Nuances</th>
                  <th>Taille</th>
                  <th>Hors ligne</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {current.banks.map((b) => (
                  <tr key={b.register}>
                    <td className="fw5">{b.register}</td>
                    <td className="nw">{b.range}</td>
                    <td>{b.dynamics}</td>
                    <td className="t12 nw">{b.sizeMb.toLocaleString("fr-FR")} Mo</td>
                    <td>
                      <Toggle checked={b.offline} onChange={(v) => void update({ offline: { register: b.register, value: v } })} label={`Registre ${b.register} disponible hors ligne`} disabled={b.status !== "published"} />
                    </td>
                    <td>{b.status === "published" ? <Tag tone="ok">Publié</Tag> : <Tag tone="warn">Normalisation</Tag>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <input ref={fileInput} type="file" accept=".wav,audio/wav,audio/x-wav" className="sr-only" aria-label="Fichier WAV" onChange={(e) => pickFile(e.target.files?.[0])} />
          <button
            type="button"
            className="dropzone mt-16"
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pickFile(e.dataTransfer.files[0]);
            }}
          >
            <Icon name="upload" size={18} />
            Déposez des WAV : découpés, normalisés et convertis (AAC + Opus)
          </button>
        </Card>
        <Card title={current.name}>
          <div className="col gap-12">
            <TextField label="Transposition" value={current.transposition} onChange={() => undefined} readOnly />
            {current.transposition !== "—" && (
              <SwitchRow checked={current.transposedDisplay} onChange={(v) => void update({ transposedDisplay: v })}>
                Affichage transposé pour l'élève
              </SwitchRow>
            )}
            <TextField label="Tessiture écrite" value={current.range} onChange={() => undefined} readOnly />
            {current.fingerings && <TextField label="Table de doigtés" value={current.fingerings} onChange={() => undefined} readOnly icon="file" />}
            <Note tone="mint" icon="info">
              {current.usage}
            </Note>
          </div>
        </Card>
      </div>
      {uploading && (
        <UploadModal
          file={uploading}
          instrument={current}
          onClose={() => setUploading(null)}
          onDone={(next) => {
            replace(next);
            setUploading(null);
          }}
        />
      )}
    </Page>
  );
}

function UploadModal({ file, instrument, onClose, onDone }: { file: File; instrument: Instrument; onClose: () => void; onDone: (i: Instrument) => void }) {
  const [register, setRegister] = useState("");
  const [range, setRange] = useState("");
  const [offline, setOffline] = useState(false);
  const sizeMb = Math.max(0.1, Math.round((file.size / 1_000_000) * 10) / 10);
  async function upload() {
    const next = await callApi("admin.instrument.update", { instrumentId: instrument.id, upload: { register: register.trim(), range: range.trim(), sizeMb } });
    onDone(next);
    toast.success(`Registre « ${register.trim()} » en cours de normalisation${offline ? " ; activez le mode hors ligne une fois publié" : ""}`);
  }
  return (
    <Modal
      title="Nouveau registre"
      subtitle={`${instrument.name} · ${file.name} (${sizeMb.toLocaleString("fr-FR")} Mo)`}
      onClose={onClose}
      width={460}
      footer={
        <>
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn pri" onClick={upload} disabled={register.trim().length < 2 || range.trim().length < 2}>
            Téléverser
          </AsyncButton>
        </>
      }
    >
      <div className="col gap-12">
        <TextField label="Registre" value={register} onChange={setRegister} maxLength={40} placeholder="Ex. Aigu" data-autofocus />
        <TextField label="Son réel" value={range} onChange={setRange} maxLength={40} placeholder="Ex. Do♯5 → Sol5" />
        <SwitchRow checked={offline} onChange={setOffline} hint="Possible une fois la normalisation terminée">
          Proposer hors ligne
        </SwitchRow>
        <Note tone="mint" icon="info">
          Le fichier est découpé, normalisé puis converti côté serveur. Il n'est jamais lu ni exécuté par le navigateur.
        </Note>
      </div>
    </Modal>
  );
}
