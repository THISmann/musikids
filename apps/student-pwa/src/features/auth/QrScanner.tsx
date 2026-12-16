import { useEffect, useRef, useState } from "react";
import { BottomSheet } from "../../ui/components/BottomSheet";
import { Button } from "../../ui/components/Button";
import { detectorCtor } from "./qrSupport";
import { codeFromQr } from "./studentCode";

/**
 * Lecture de la carte QR du code élève avec la caméra arrière. Le flux
 * vidéo reste sur l'appareil et la caméra est coupée dès la fermeture.
 */
export function QrScanner({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const Ctor = detectorCtor();
    if (!Ctor) return;
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;
    const detector = new Ctor({ formats: ["qr_code"] });

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (s) => {
        stream = s;
        const video = videoRef.current;
        if (!video || stopped) return;
        video.srcObject = s;
        await video.play();
        const scan = async () => {
          if (stopped) return;
          const codes = await detector.detect(video).catch(() => []);
          const code = codes.map((c) => codeFromQr(c.rawValue)).find(Boolean);
          if (code) onCode(code);
          else frame = requestAnimationFrame(() => void scan());
        };
        void scan();
      })
      .catch(() => setError("La caméra n'est pas disponible. Tu peux écrire ton code."));

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onCode]);

  return (
    <BottomSheet open={open} onClose={onClose} labelledBy="qr-title">
      <h2 id="qr-title" className="t-h1 center mt-16">
        Montre ta carte
      </h2>
      <p className="t-body muted center mt-8">Place le QR code de ta carte dans le cadre.</p>
      <div className="mt-16" style={{ borderRadius: 22, overflow: "hidden", background: "var(--ink-900)", aspectRatio: "1" }}>
        {error ? (
          <p className="t-body center" style={{ color: "#fff", padding: 24 }} role="alert">
            {error}
          </p>
        ) : (
          <video ref={videoRef} muted playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        )}
      </div>
      <Button block variant="soft" className="mt-16" onClick={onClose}>
        Fermer
      </Button>
    </BottomSheet>
  );
}
