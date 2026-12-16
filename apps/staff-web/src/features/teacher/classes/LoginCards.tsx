import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { env } from "../../../config/env";
import type { ClassDetail, Student } from "../../../services/api/contracts/classes";
import { Icon, Illustration } from "../../../ui/components/Icon";
import { Modal } from "../../../ui/components/Modal";
import { Note } from "../../../ui/components/primitives";
import { QrCode } from "../../../ui/components/QrCode";

/** Contenu imprimé seul (le reste de la page est masqué à l'impression). */
function PrintArea({ children }: { children: ReactNode }) {
  return createPortal(<div className="print-area">{children}</div>, document.body);
}

function loginUrl(code: string) {
  return `${env.studentAppUrl}/connexion?code=${encodeURIComponent(code)}`;
}

function LoginCard({ student, cls }: { student: Student; cls: ClassDetail }) {
  return (
    <div className="login-card">
      <QrCode value={loginUrl(student.code)} size={92} label={`QR code de connexion de ${student.firstName}`} />
      <div className="col gap-4 min0">
        <span className="t-serif" style={{ fontSize: 18 }}>
          {student.firstName}
        </span>
        <span className="mono fw6" style={{ fontSize: 17, letterSpacing: "0.08em" }}>
          {student.code}
        </span>
        <span className="t11 muted">
          {cls.name} · {cls.schedule}
        </span>
        <span className="t11 muted">Scanne-moi, puis choisis tes 3 images secrètes.</span>
      </div>
    </div>
  );
}

/** Cartes de connexion : QR code + code élève. Les images secrètes ne sont jamais imprimées. */
export function LoginCardsModal({ cls, students, onClose }: { cls: ClassDetail; students: Student[]; onClose: () => void }) {
  return (
    <Modal
      title="Cartes de connexion QR"
      subtitle={`${String(students.length)} carte(s) · ${cls.name}`}
      onClose={onClose}
      width={760}
      footer={
        <>
          <button type="button" className="wbtn" onClick={onClose}>
            Fermer
          </button>
          <button type="button" className="wbtn pri" onClick={() => window.print()} disabled={!students.length}>
            <Icon name="printer" size={16} />
            Imprimer
          </button>
        </>
      }
    >
      <Note tone="mint" icon="shield">
        Le QR code ne contient que l'adresse de l'application et le code élève. L'enfant se connecte ensuite avec ses images secrètes, qui ne figurent
        pas sur la carte.
      </Note>
      <div className="print-sheet">
        {students.map((s) => (
          <LoginCard key={s.id} student={s} cls={cls} />
        ))}
      </div>
      <PrintArea>
        <h1 className="t-serif" style={{ fontSize: 20, marginBottom: 12 }}>
          {cls.name} · cartes de connexion
        </h1>
        <div className="print-sheet">
          {students.map((s) => (
            <LoginCard key={s.id} student={s} cls={cls} />
          ))}
        </div>
      </PrintArea>
    </Modal>
  );
}

function InstallSheet({ cls }: { cls: ClassDetail }) {
  return (
    <div className="col gap-16">
      <div className="row gap-16 top">
        <div className="col gap-8 grow">
          <span className="t-serif" style={{ fontSize: 24 }}>
            Installer MusiKids
          </span>
          <span className="t13 muted">
            Classe {cls.name} · {cls.schedule}
          </span>
          <ol className="col gap-8 t13 mt-8" style={{ listStyle: "decimal", paddingLeft: 18 }}>
            <li>
              Ouvrez <b>{env.studentAppUrl.replace(/^https?:\/\//, "")}</b> sur le téléphone ou la tablette de votre enfant (ou scannez le QR code).
            </li>
            <li>Sur iPhone : bouton Partager puis « Sur l'écran d'accueil ». Sur Android : menu ⋮ puis « Installer l'application ».</li>
            <li>Votre enfant crée son compte. Vous recevez un e-mail pour valider son inscription : sans votre accord, il ne peut pas rejoindre la classe.</li>
            <li>Il communique son code élève (ex. LEA-4821) au professeur, qui l'ajoute à la classe.</li>
          </ol>
        </div>
        <QrCode value={env.studentAppUrl} size={130} label="QR code de l'application MusiKids" />
      </div>
      <Note tone="mint" icon="shield">
        Aucune publicité, aucune donnée revendue. Seuls le prénom, l'âge et la progression sont visibles du professeur. Le micro ne sert qu'aux
        exercices et aux enregistrements demandés.
      </Note>
    </div>
  );
}

/** Fiche à remettre aux familles pour installer l'application élève. */
export function InstallSheetModal({ cls, onClose }: { cls: ClassDetail; onClose: () => void }) {
  return (
    <Modal
      title="Fiche d'installation pour les familles"
      onClose={onClose}
      width={640}
      footer={
        <>
          <button type="button" className="wbtn" onClick={onClose}>
            Fermer
          </button>
          <button type="button" className="wbtn pri" onClick={() => window.print()}>
            <Icon name="printer" size={16} />
            Imprimer
          </button>
        </>
      }
    >
      <div className="wcard">
        <InstallSheet cls={cls} />
      </div>
      <PrintArea>
        <div className="row gap-12" style={{ marginBottom: 16 }}>
          <Illustration name="mascot" width={48} height={56} />
          <span className="t-serif" style={{ fontSize: 26 }}>
            MusiKids
          </span>
        </div>
        <InstallSheet cls={cls} />
      </PrintArea>
    </Modal>
  );
}
