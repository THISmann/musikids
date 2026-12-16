import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { parseNote } from "@musikids/music-core/music/notes";
import { createRng } from "@musikids/music-core/music/random";
import { Staff } from "@musikids/music-core/react/Staff";
import type { Correction, SkillValue } from "../../../services/api/contracts/homework";
import { clock, MELODIES, MelodyPlayer } from "../../../services/audio/audio";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { TextArea } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Avatar, Card, Empty, ErrorState, Note, PageSkeleton, Seg, Stars, Tag } from "../../../ui/components/primitives";
import { VoiceNote } from "../../../ui/components/VoiceNote";
import { fmt, plural } from "../../../ui/format";
import { Crumbs, Page, refreshShell } from "../../../ui/layout/StaffShell";

const SKILL_OPTIONS: { value: SkillValue; label: string }[] = [
  { value: "acquired", label: "Acquis" },
  { value: "progress", label: "En cours" },
  { value: "not", label: "Non acquis" },
];
const SPEEDS = [
  { value: "0.75", label: "0,75×" },
  { value: "1", label: "1×" },
  { value: "1.25", label: "1,25×" },
] as const;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 9.2 File de correction : enregistrements et photos à évaluer. */
export default function CorrectionsPage() {
  const { correctionId } = useParams();
  const navigate = useNavigate();
  const queue = useQuery("teacher.corrections", {});

  if (queue.error) return <Page title="Corrections"><ErrorState message="Impossible de charger les corrections." onRetry={() => void queue.reload()} /></Page>;
  if (!queue.data) return <Page title="Corrections"><PageSkeleton /></Page>;
  const pending = queue.data.pending;
  const index = Math.max(0, pending.findIndex((c) => c.id === correctionId));
  const current = pending[index];

  if (!current) {
    return (
      <Page title="Corrections">
        <Empty icon="check-sq" title="Tout est corrigé !">
          {plural(queue.data.doneCount, "rendu corrigé", "rendus corrigés")}. Les nouveaux enregistrements et photos arriveront ici.
        </Empty>
        <Link to="/prof/devoirs" className="wbtn sec" style={{ alignSelf: "center" }}>
          Voir les devoirs
        </Link>
      </Page>
    );
  }

  const go = (i: number) => {
    const target = pending[i];
    if (target) void navigate(`/prof/corrections/${target.id}`, { replace: true });
  };

  async function done() {
    refreshShell();
    const next = pending[index + 1] ?? pending[index - 1];
    await queue.reload();
    void navigate(next ? `/prof/corrections/${next.id}` : "/prof/corrections", { replace: true });
  }

  return (
    <Page
      title={`${current.firstName} · ${current.homeworkTitle}`}
      crumb={<Crumbs items={[{ label: "Corrections", to: "/prof/corrections" }, { label: `${current.homeworkTitle} · ${current.className}` }]} />}
      actions={
        <>
          <button type="button" className="wbtn sec" onClick={() => go(index - 1)} disabled={index === 0}>
            <Icon name="back" size={16} />
            Précédent
          </button>
          <button type="button" className="wbtn sec" onClick={() => go(index + 1)} disabled={index >= pending.length - 1}>
            Suivant
            <Icon name="chev" size={16} />
          </button>
        </>
      }
    >
      <div className="corrections">
        <nav className="wcard" style={{ padding: "12px 8px" }} aria-label="Rendus à corriger">
          <div className="t11 muted2 upper" style={{ letterSpacing: "0.08em", padding: "2px 12px 8px" }}>
            À corriger · {pending.length}
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {pending.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/prof/corrections/${c.id}`}
                  replace
                  className="row gap-12"
                  aria-current={c.id === current.id ? "page" : undefined}
                  style={{ padding: "10px 12px", borderRadius: 12, background: c.id === current.id ? "var(--mint-100)" : undefined, boxShadow: c.id === current.id ? "inset 3px 0 0 var(--teal-600)" : undefined }}
                >
                  <Avatar name={c.firstName} tone={c.tone} size={32} />
                  <div className="grow min0">
                    <b className="fw5 t13" style={{ display: "block" }}>
                      {c.firstName}
                    </b>
                    <span className="t11 muted">
                      {c.late ? "En retard" : `Rendu ${fmt.shortDate(c.submittedAt)}`} · {c.kind === "photo" ? "photo" : clock(c.durationSec * 1000)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="sep" style={{ margin: "10px 6px" }} />
          <div className="t11 muted2" style={{ padding: "0 12px" }}>
            Corrigés · {queue.data.doneCount}
          </div>
        </nav>

        <div className="col gap-16 min0">
          {current.kind === "audio" ? <AudioSubmission key={current.id} c={current} /> : <PhotoSubmission c={current} />}
          {current.analysis && (
            <Card title="Analyse automatique" subtitle="Détection de hauteur sur l'enregistrement : à confirmer à l'écoute" actions={<Tag tone="grey">Indicative</Tag>}>
              <div className="grid2">
                <Metric label="Justesse (± 50 cents)" value={current.analysis.pitch} />
                <Metric label="Régularité du tempo" value={current.analysis.tempo} />
              </div>
              {current.analysis.warning && (
                <div className="mt-16">
                  <Note tone="sand" icon="info">
                    {current.analysis.warning}
                  </Note>
                </div>
              )}
            </Card>
          )}
          <Card title="Consigne du devoir">
            <p className="t13 muted" style={{ lineHeight: 1.55 }}>
              {current.instructions}
            </p>
          </Card>
        </div>

        <ReviewPanel key={current.id} c={current} onDone={done} />
      </div>
    </Page>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="col gap-8">
      <span className="t12 muted">{label}</span>
      <div className="row gap-8">
        <span className="bar fluid">
          <i style={{ width: `${String(value)}%`, background: "var(--teal-600)" }} />
        </span>
        <b className="fw5">{value} %</b>
      </div>
    </div>
  );
}

function AudioSubmission({ c }: { c: Correction }) {
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["value"]>("1");
  const onTick = useCallback((pos: number, isPlaying: boolean) => {
    setPosition(pos);
    setPlaying(isPlaying);
  }, []);
  const player = useMemo(() => new MelodyPlayer(MELODIES[c.melody] ?? MELODIES["gamme-do"] ?? [], c.durationSec || 30, onTick), [c.melody, c.durationSec, onTick]);
  useEffect(() => () => player.dispose(), [player]);

  const bars = useMemo(() => {
    const rng = createRng(hash(c.id));
    return Array.from({ length: 110 }, (_, i) => 10 + Math.round(Math.abs(Math.sin(i / 4.5)) * 32 + rng() * 18));
  }, [c.id]);
  const progress = player.durationMs ? position / player.durationMs : 0;

  return (
    <Card
      title={`Enregistrement de ${c.firstName}`}
      subtitle={`${c.device} · rendu ${fmt.dateTime(c.submittedAt)} · converti pour tous les navigateurs`}
      actions={<Tag tone="grey">{c.attempt === 1 ? "1ᵉʳ" : `${String(c.attempt)}ᵉ`} essai sur {c.attemptsAllowed}</Tag>}
    >
      <div className="row gap-16">
        <button
          type="button"
          className="ibtn"
          style={{ width: 52, height: 52, background: "var(--teal-600)", color: "#fff", borderRadius: "50%" }}
          onClick={() => (playing ? player.pause() : void player.play())}
          aria-label={playing ? "Pause" : "Écouter l'enregistrement"}
        >
          <Icon name={playing ? "pause" : "play"} size={22} />
        </button>
        <div
          className="wave grow"
          style={{ height: 60, cursor: "pointer" }}
          role="slider"
          tabIndex={0}
          aria-label="Position de lecture"
          aria-valuemin={0}
          aria-valuemax={Math.round(player.durationMs / 1000)}
          aria-valuenow={Math.round(position / 1000)}
          aria-valuetext={`${clock(position)} sur ${clock(player.durationMs)}`}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            player.seek(((e.clientX - rect.left) / rect.width) * player.durationMs);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") player.seek(position + 5000);
            else if (e.key === "ArrowLeft") player.seek(position - 5000);
            else if (e.key === " ") {
              e.preventDefault();
              if (playing) player.pause();
              else void player.play();
            }
          }}
        >
          {bars.map((h, i) => (
            <i key={i} style={{ height: h, background: i / bars.length <= progress ? "var(--teal-600)" : "var(--ink-300)" }} />
          ))}
        </div>
      </div>
      <div className="row between wrap gap-8 mt-12 t12 muted">
        <span>
          {clock(position)} / {clock(player.durationMs)}
        </span>
        <div className="row gap-8">
          <span>Vitesse</span>
          <Seg
            label="Vitesse de lecture"
            value={speed}
            onChange={(v) => {
              setSpeed(v);
              player.setRate(Number(v));
            }}
            options={SPEEDS}
          />
        </div>
      </div>
    </Card>
  );
}

function PhotoSubmission({ c }: { c: Correction }) {
  const notes = (MELODIES[c.melody] ?? MELODIES["gamme-do"] ?? []).slice(0, 8).map(([midi]) => {
    const names = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"];
    return { note: parseNote(`${names[midi % 12] ?? "C"}${String(Math.floor(midi / 12) - 1)}`) };
  });
  return (
    <Card title={`Photo de ${c.firstName}`} subtitle={`${c.device} · rendue ${fmt.dateTime(c.submittedAt)}`} actions={<Tag tone="grey">Photo</Tag>}>
      <figure className="photo-sheet" style={{ margin: 0 }}>
        <div className="staff-box" style={{ transform: "rotate(-1.2deg)", background: "#fffdf6" }}>
          <Staff clef="treble" notes={notes} label={`Partition écrite à la main par ${c.firstName}`} />
        </div>
        <figcaption className="t11 muted mt-8">Agrandir avec le zoom du navigateur (Ctrl +) pour vérifier les détails.</figcaption>
      </figure>
    </Card>
  );
}

function ReviewPanel({ c, onDone }: { c: Correction; onDone: () => Promise<void> }) {
  const [skills, setSkills] = useState<Record<string, SkillValue>>({});
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [voiceSec, setVoiceSec] = useState<number | null>(null);
  const complete = c.skills.every((s) => skills[s]);

  async function submit(outcome: "published" | "redo") {
    if (outcome === "redo" && !(await confirmAction({ title: "Renvoyer « À refaire » ?", message: `${c.firstName} pourra enregistrer à nouveau. Votre commentaire lui sera transmis.`, confirmLabel: "Renvoyer" }))) return;
    await callApi("teacher.correction.publish", { correctionId: c.id, skills, stars, comment: comment.trim(), voiceCommentSec: voiceSec ?? 0, outcome });
    toast.success(outcome === "published" ? `Correction publiée pour ${c.firstName}` : `Renvoyé à ${c.firstName}`);
    await onDone();
  }

  return (
    <div className="wcard col gap-16">
      <b className="fw6">Correction</b>
      {c.skills.map((s) => (
        <div key={s} className="row between wrap gap-8 t13">
          <span>{s}</span>
          <Seg label={s} value={skills[s] ?? ("" as SkillValue)} onChange={(v) => setSkills({ ...skills, [s]: v })} options={SKILL_OPTIONS} />
        </div>
      ))}
      <div className="sep" />
      <div className="row between t13">
        <span>Note</span>
        <Stars value={stars} onChange={setStars} />
      </div>
      <TextArea label="Commentaire écrit" value={comment} onChange={setComment} maxLength={600} rows={3} placeholder={`Ex. Très beau tempo, ${c.firstName} !`} />
      <div className="field">
        <span className="t12 fw5" style={{ color: "var(--ink-600)" }}>
          Commentaire vocal
        </span>
        <VoiceNote onChange={setVoiceSec} label="Enregistrer un commentaire" />
      </div>
      <div className="col gap-8" style={{ marginTop: "auto" }}>
        <AsyncButton className="wbtn pri" onClick={() => submit("published")} disabled={!complete} title={complete ? undefined : "Évaluez chaque compétence"}>
          <Icon name="check" size={16} />
          Publier la correction
        </AsyncButton>
        <AsyncButton className="wbtn danger" onClick={() => submit("redo")}>
          Renvoyer « À refaire »
        </AsyncButton>
        <span className="t11 muted2 center">{c.firstName} reçoit une notification, son parent un e-mail.</span>
      </div>
    </div>
  );
}
