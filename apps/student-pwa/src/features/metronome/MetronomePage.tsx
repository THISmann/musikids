import { useEffect, useRef, useState } from "react";
import { audio } from "../../services/audio/AudioEngine";
import { playStream } from "../../services/audio/scheduler";
import { Button } from "../../ui/components/Button";
import { Segmented } from "../../ui/components/controls";
import { Metronome, type BeatClock } from "../../ui/components/Metronome";
import { TopBar } from "../../ui/components/TopBar";

type Meter = "2" | "3" | "4";
const METERS: readonly { value: Meter; label: string }[] = [
  { value: "2", label: "2 temps" },
  { value: "3", label: "3 temps" },
  { value: "4", label: "4 temps" },
];

/** Métronome libre : tempo, nombre de temps, son et balancier. */
export default function MetronomePage() {
  const [bpm, setBpm] = useState(80);
  const [meter, setMeter] = useState<Meter>("4");
  const [clock, setClock] = useState<BeatClock | null>(null);
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => () => stop.current?.(), []);

  async function start() {
    await audio.unlock();
    stop.current?.();
    const startMs = audio.nowMs() + 200;
    const beatMs = 60000 / bpm;
    const beats = Number(meter);
    let i = 0;
    stop.current = playStream(() => {
      const beat = i++;
      return { atMs: startMs + beat * beatMs, play: (at) => audio.playPercussion(beat % beats === 0 ? "accent" : "click", at) };
    });
    setClock({ startMs, beatMs, beats });
  }

  function halt() {
    stop.current?.();
    stop.current = null;
    setClock(null);
  }

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content narrow center">
        <TopBar fallback="/ateliers" />
        <h1 className="t-h1 mt-8">Métronome</h1>
        <p className="t-body muted mt-8">Il garde le tempo pendant que tu joues ou que tu chantes.</p>
        <div className="card mt-24">
          <Metronome large clock={clock} beats={Number(meter)} bpm={bpm} disabled={clock !== null} onBpm={setBpm} />
        </div>
        <div className="mt-16">
          <Segmented
            label="Nombre de temps"
            options={METERS}
            value={meter}
            onChange={(m) => {
              halt();
              setMeter(m);
            }}
          />
        </div>
        <div className="actions stretch">
          {clock ? (
            <Button block variant="soft" icon="close" onClick={halt}>
              Arrêter
            </Button>
          ) : (
            <Button block icon="play" onClick={() => void start()}>
              Démarrer
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
