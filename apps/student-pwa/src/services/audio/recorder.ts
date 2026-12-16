/**
 * Enregistrement des devoirs chantés ou joués (MediaRecorder).
 *
 * Le micro n'est ouvert qu'à la demande et refermé dès la fin : l'indicateur
 * micro du système s'éteint. L'audio reste sur l'appareil jusqu'à l'envoi
 * du devoir, qui passe par la file d'envoi différé.
 */
export const MAX_RECORDING_MS = 90_000;

export interface Recording {
  readonly blob: Blob;
  readonly durationMs: number;
}

export function recordingSupported(): boolean {
  return typeof MediaRecorder !== "undefined" && "mediaDevices" in navigator && "getUserMedia" in navigator.mediaDevices;
}

function pickMimeType(): string | undefined {
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
}

export class Recorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private timeout: ReturnType<typeof setTimeout> | null = null;

  async start(onAutoStop: (recording: Recording) => void): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const mimeType = pickMimeType();
    this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
    this.chunks = [];
    this.recorder.addEventListener("dataavailable", (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    });
    this.recorder.start(250);
    this.startedAt = performance.now();
    this.timeout = setTimeout(() => void this.stop().then(onAutoStop), MAX_RECORDING_MS);
  }

  stop(): Promise<Recording> {
    return new Promise((resolve, reject) => {
      const recorder = this.recorder;
      if (!recorder) {
        reject(new Error("Aucun enregistrement en cours"));
        return;
      }
      if (this.timeout) clearTimeout(this.timeout);
      recorder.addEventListener(
        "stop",
        () => {
          const blob = new Blob(this.chunks, { type: recorder.mimeType || "audio/webm" });
          this.release();
          resolve({ blob, durationMs: Math.round(performance.now() - this.startedAt) });
        },
        { once: true },
      );
      recorder.stop();
    });
  }

  release(): void {
    if (this.timeout) clearTimeout(this.timeout);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.recorder = null;
  }
}
