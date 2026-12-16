import { useState } from "react";
import { BottomSheet } from "../../ui/components/BottomSheet";
import { Button } from "../../ui/components/Button";
import { Icon } from "../../ui/components/Icon";
import { QrCode } from "../../ui/components/QrCode";

/**
 * Code élève à montrer au professeur (5.0, profil). Le QR code agrandi
 * s'ouvre dans un panneau pour être scanné facilement.
 */
export function StudentCodeCard({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="tile a-sand row gap-16" style={{ padding: 16, width: "100%", textAlign: "left" }} onClick={() => setOpen(true)}>
        <span style={{ width: 64, height: 64, borderRadius: 12, background: "#fff", display: "grid", placeItems: "center", flex: "none" }}>
          <QrCode value={code} size={52} label={`QR code du code élève ${code}`} />
        </span>
        <span className="grow">
          <span className="t-cap muted" style={{ display: "block" }}>
            Mon code élève
          </span>
          <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: "0.14em" }}>{code}</span>
        </span>
        <Icon name="qr" label="Agrandir le QR code" />
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} labelledBy="code-title">
        <h2 id="code-title" className="t-h1 center mt-16">
          Mon code élève
        </h2>
        <p className="t-cap muted center mt-8">Ton professeur scanne ce QR code pour t'ajouter à sa classe.</p>
        <div className="center mt-16">
          <QrCode value={code} size={220} label={`QR code du code élève ${code}`} />
        </div>
        <div className="center mt-12" style={{ fontSize: 28, fontWeight: 600, letterSpacing: "0.14em" }}>
          {code}
        </div>
        <Button block className="mt-24" onClick={() => setOpen(false)}>
          Fermer
        </Button>
      </BottomSheet>
    </>
  );
}
