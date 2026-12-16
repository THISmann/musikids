import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { useSession } from "../../services/session/sessionStore";
import { Icon, Mascot, type IconName } from "../../ui/components/Icon";
import { LockedClassSheet } from "../../features/classes/LockedClassSheet";

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: "/accueil", label: "Accueil", icon: "home" },
  { to: "/quotidien", label: "Quotidien", icon: "sun" },
  { to: "/cours", label: "Cours", icon: "book" },
  { to: "/ateliers", label: "Ateliers", icon: "headphones" },
  { to: "/classes", label: "Classes", icon: "users" },
  { to: "/orchestre", label: "Orchestre", icon: "music" },
];

/**
 * Gabarit des écrans à onglets : 6 onglets fixes, libellés toujours
 * visibles. Barre en bas sur téléphone et tablette portrait, rail à gauche
 * à partir de 1024 px.
 */
export function AppShell() {
  const guest = useSession((s) => s.status === "guest");
  const [lockedOpen, setLockedOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <>
      <a href="#main" className="visually-hidden">
        Aller au contenu
      </a>
      <div className="with-tabs">
        <Outlet />
      </div>
      <nav className="tabbar" aria-label="Navigation principale">
        <div className="brand" aria-hidden="true">
          <Mascot size={44} />
        </div>
        {TABS.map((tab) => {
          const locked = guest && (tab.to === "/classes" || tab.to === "/orchestre" || tab.to === "/quotidien");
          if (locked) {
            return (
              <button key={tab.to} type="button" className="tab locked" onClick={() => setLockedOpen(true)}>
                <span className="pill">
                  <Icon name="lock" />
                </span>
                {tab.label}
                <span className="visually-hidden"> (connecte-toi pour y accéder)</span>
              </button>
            );
          }
          return (
            <NavLink key={tab.to} to={tab.to} className="tab">
              <span className="pill">
                <Icon name={tab.icon} />
              </span>
              {tab.label}
            </NavLink>
          );
        })}
      </nav>
      <LockedClassSheet
        open={lockedOpen}
        onClose={() => setLockedOpen(false)}
        onLogin={() => {
          setLockedOpen(false);
          void navigate("/connexion");
        }}
        onSignup={() => {
          setLockedOpen(false);
          void navigate("/inscription/1");
        }}
      />
    </>
  );
}
