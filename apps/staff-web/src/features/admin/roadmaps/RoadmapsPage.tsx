import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { ModuleKey, RoadmapSummary } from "../../../services/api/contracts/admin";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { SelectField, TextField } from "../../../ui/components/fields";
import { Arch, Icon } from "../../../ui/components/Icon";
import { Menu } from "../../../ui/components/Menu";
import { Modal } from "../../../ui/components/Modal";
import { ErrorState, Note, Skeleton, Tag, Toggle } from "../../../ui/components/primitives";
import { downloadText, fmt, plural } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";
import { MODULES, STATUS_TAG } from "../contentUi";

type Source = "blank" | "template" | "duplicate" | "import";
const MAX_IMPORT_BYTES = 200_000;

/** 10.1 Feuilles de route : modules, statut, version, élèves, accès sans compte. */
export default function RoadmapsPage() {
  const list = useQuery("admin.roadmaps", {});
  const [module, setModule] = useState<ModuleKey>("solfege");
  const [creating, setCreating] = useState<Source | null>(null);
  const navigate = useNavigate();
  const rows = (list.data ?? []).filter((r) => r.module === module);
  const moduleLabel = MODULES.find((m) => m.key === module)?.label ?? "";

  async function toggleGuest(r: RoadmapSummary, value: boolean) {
    try {
      await callApi("admin.roadmap.update", { roadmapId: r.id, guestAccess: value });
      if (list.data) list.setData(list.data.map((x) => (x.id === r.id ? { ...x, guestAccess: value, draftVersion: x.draftVersion ?? (x.version ?? 0) + 1 } : x)));
      toast.success(value ? "Ouverte aux élèves sans compte (au prochain brouillon publié)" : "Réservée aux élèves inscrits");
    } catch (e) {
      toast.error(e);
    }
  }

  async function exportJson(r: RoadmapSummary) {
    try {
      const full = await callApi("admin.roadmap", { roadmapId: r.id });
      const data = { name: full.name, module: full.module, passScore: full.passScore, quizLength: full.quizLength, steps: full.stepsList.map((s) => ({ title: s.title })) };
      downloadText(`${full.id}.json`, JSON.stringify(data, null, 2), "application/json");
    } catch (e) {
      toast.error(e);
    }
  }

  return (
    <Page
      title="Feuilles de route"
      actions={
        <Menu
          label="Nouvelle feuille de route"
          triggerClassName="wbtn pri"
          trigger={
            <>
              <Icon name="plus" size={16} />
              Nouvelle feuille de route
            </>
          }
          entries={[
            { label: "Partir de zéro", icon: "plus", onSelect: () => setCreating("blank") },
            { label: "Depuis le modèle « module EarMaster »", icon: "layers", onSelect: () => setCreating("template") },
            { label: "Dupliquer une feuille de route", icon: "copy", onSelect: () => setCreating("duplicate") },
            { label: "Importer un fichier JSON", icon: "upload", onSelect: () => setCreating("import") },
          ]}
        />
      }
    >
      <div className="row gap-12 wrap" role="tablist" aria-label="Modules">
        {MODULES.map((m) => {
          const count = (list.data ?? []).filter((r) => r.module === m.key).length;
          return (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={module === m.key}
              className="wcard row gap-12"
              style={{ padding: "10px 14px 10px 10px", ...(module === m.key ? { borderColor: "var(--teal-600)", boxShadow: "0 0 0 3px rgba(35,131,125,.12)" } : {}) }}
              onClick={() => setModule(m.key)}
            >
              <Arch illustration={m.ill} tone={m.tone} width={42} height={50} />
              <span style={{ textAlign: "left" }}>
                <b className="fw5 t13" style={{ display: "block" }}>
                  {m.label}
                </b>
                <span className="t11 muted">{plural(count, "feuille")}</span>
              </span>
            </button>
          );
        })}
        <Link to="/admin/instruments" className="wcard row gap-8" style={{ padding: "10px 14px", borderStyle: "dashed", color: "var(--teal-700)" }}>
          <Icon name="plus" size={16} />
          <span className="t13 fw5">Module</span>
        </Link>
      </div>
      {list.error ? <ErrorState message="Impossible de charger les feuilles de route." onRetry={() => void list.reload()} /> : null}
      <div className="wcard flush" role="tabpanel">
        {!list.data ? (
          <Skeleton height={240} />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Feuille de route · {moduleLabel}</th>
                  <th>Étapes</th>
                  <th>Version</th>
                  <th>Statut</th>
                  <th className="hide-tablet">Élèves en cours</th>
                  <th className="hide-laptop">Règle de passage</th>
                  <th>Sans compte</th>
                  <th className="hide-laptop">Modifiée</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link to={`/admin/feuilles-de-route/${r.id}`} className="fw5">
                        {r.name}
                      </Link>
                      <div className="t11 muted">{r.subtitle}</div>
                    </td>
                    <td>{r.steps}</td>
                    <td className="t12">
                      {r.version ? `v${String(r.version)}` : "—"}
                      {r.draftVersion && r.version ? ` · brouillon v${String(r.draftVersion)}` : ""}
                    </td>
                    <td>
                      <Tag tone={STATUS_TAG[r.status].tone}>{STATUS_TAG[r.status].label}</Tag>
                    </td>
                    <td className="hide-tablet">{r.activeStudents ?? "—"}</td>
                    <td className="hide-laptop">
                      {r.passScore}/{r.quizLength}
                    </td>
                    <td>
                      <Toggle checked={r.guestAccess} onChange={(v) => void toggleGuest(r, v)} label={`Accès sans compte pour ${r.name}`} disabled={r.status === "archived"} />
                    </td>
                    <td className="t12 muted hide-laptop">
                      {r.updatedBy} · {fmt.dayMonth(r.updatedAt)}
                    </td>
                    <td>
                      <Menu
                        label={`Actions pour ${r.name}`}
                        trigger={<Icon name="dots" size={18} />}
                        entries={[
                          { label: "Ouvrir l'éditeur", icon: "edit", onSelect: () => void navigate(`/admin/feuilles-de-route/${r.id}`) },
                          { label: "Dupliquer", icon: "copy", onSelect: () => setCreating("duplicate") },
                          { label: "Exporter en JSON", icon: "download", onSelect: () => void exportJson(r) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="muted center" style={{ padding: 28 }}>
                      Aucune feuille de route pour ce module.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Note tone="mint" icon="info">
        Les feuilles de route, les cours et les quiz d'étape sont les mêmes pour tous les élèves. Seul l'administrateur peut les créer, les modifier, changer
        l'ordre des étapes ou la règle de passage. « Sans compte » rend la feuille accessible en mode découverte.
      </Note>
      {creating && <CreateRoadmapModal source={creating} module={module} roadmaps={list.data ?? []} onClose={() => setCreating(null)} />}
    </Page>
  );
}

function CreateRoadmapModal({ source, module: initialModule, roadmaps, onClose }: { source: Source; module: ModuleKey; roadmaps: RoadmapSummary[]; onClose: () => void }) {
  const navigate = useNavigate();
  const [module, setModule] = useState<ModuleKey>(initialModule);
  const [name, setName] = useState(source === "template" ? "Solfège · module EarMaster" : "");
  const [duplicateOf, setDuplicateOf] = useState(roadmaps[0]?.id ?? "");
  const [json, setJson] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const titles: Record<Source, string> = {
    blank: "Partir de zéro",
    template: "Depuis le modèle « module EarMaster »",
    duplicate: "Dupliquer une feuille de route",
    import: "Importer un fichier JSON",
  };
  const valid = name.trim().length >= 3 && (source !== "duplicate" || duplicateOf !== "") && (source !== "import" || json !== null);

  async function onFile(file: File | undefined) {
    setFileError(null);
    setJson(null);
    setFileName(null);
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setFileError("Fichier trop volumineux (200 Ko au maximum).");
      return;
    }
    if (!/\.json$/i.test(file.name) && file.type !== "application/json") {
      setFileError("Choisissez un fichier .json.");
      return;
    }
    const text = await file.text();
    try {
      const parsed: unknown = JSON.parse(text);
      const importedName = typeof parsed === "object" && parsed !== null && "name" in parsed && typeof parsed.name === "string" ? parsed.name : null;
      if (importedName && !name) setName(importedName.slice(0, 80));
    } catch {
      setFileError("Ce fichier n'est pas un JSON valide.");
      return;
    }
    setJson(text);
    setFileName(file.name);
  }

  async function create() {
    const created = await callApi("admin.roadmap.create", { module, name: name.trim(), source, duplicateOf: source === "duplicate" ? duplicateOf : null, json: source === "import" ? json : null });
    toast.success("Feuille de route créée en brouillon");
    void navigate(`/admin/feuilles-de-route/${created.id}`);
  }

  return (
    <Modal
      title="Nouvelle feuille de route"
      subtitle={titles[source]}
      onClose={onClose}
      width={500}
      footer={
        <>
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn pri" onClick={create} disabled={!valid}>
            Créer le brouillon
          </AsyncButton>
        </>
      }
    >
      <div className="col gap-12">
        <SelectField label="Module" value={module} onChange={setModule} options={MODULES.map((m) => ({ value: m.key, label: m.label }))} />
        <TextField label="Nom" value={name} onChange={setName} maxLength={80} placeholder="Ex. Solfège · Initiation 3" data-autofocus />
        {source === "duplicate" && <SelectField label="Feuille à dupliquer" value={duplicateOf} onChange={setDuplicateOf} options={roadmaps.map((r) => ({ value: r.id, label: r.name }))} />}
        {source === "import" && (
          <div className="field">
            <span className="t12 fw5" style={{ color: "var(--ink-600)" }}>
              Fichier JSON
            </span>
            <input ref={fileInput} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} aria-label="Fichier JSON à importer" />
            <button type="button" className="wbtn sec" onClick={() => fileInput.current?.click()}>
              <Icon name="upload" size={16} />
              {fileName ?? "Choisir un fichier"}
            </button>
            {fileError ? (
              <span className="error" role="alert">
                {fileError}
              </span>
            ) : (
              <span className="hint">Format attendu : {"{ \"name\": \"…\", \"steps\": [{ \"title\": \"…\" }] }"}. Le contenu est vérifié par le serveur.</span>
            )}
          </div>
        )}
        {source === "template" && <Note tone="mint" icon="layers">10 étapes préremplies (écoute, rythme, portée, notes, durées, intervalles, accords, mélodies, dictée, bilan), à compléter.</Note>}
      </div>
    </Modal>
  );
}
