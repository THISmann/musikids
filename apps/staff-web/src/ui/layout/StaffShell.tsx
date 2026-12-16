import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { useSession } from "../../services/session/sessionStore";
import { useQuery } from "../../services/useApi";
import { create } from "zustand";
import { Icon, type IconName } from "../components/Icon";
import { Menu } from "../components/Menu";
import { Avatar } from "../components/primitives";
import { CLASS_HEX } from "../format";

interface NavEntry {
  to: string;
  label: string;
  icon: IconName;
  count?: number;
}

const ShellContext = createContext<{ openNav: () => void }>({ openNav: () => undefined });

/** Les écrans signalent un changement qui modifie les compteurs du menu. */
const useShellVersion = create<{ version: number; bump: () => void }>()((set, get) => ({
  version: 0,
  bump: () => set({ version: get().version + 1 }),
}));
export const refreshShell = () => useShellVersion.getState().bump();

function useCounts(role: "teacher" | "admin") {
  const version = useShellVersion((s) => s.version);
  const corrections = useQuery("teacher.corrections", role === "teacher" ? {} : null);
  const classes = useQuery("teacher.classes", role === "teacher" ? {} : null);
  const collections = useQuery("admin.collections", role === "admin" ? {} : null);
  const reports = useQuery("admin.moderation", role === "admin" ? {} : null);
  const reloads = [corrections.reload, classes.reload, collections.reload, reports.reload];
  useEffect(() => {
    if (version === 0) return;
    for (const reload of reloads) void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rechargement déclenché par la seule version
  }, [version]);
  return {
    corrections: corrections.data?.pending.length,
    classes: classes.data ?? [],
    toVerify: collections.data?.reduce((n, c) => n + c.entries.filter((e) => e.verification !== "verified").length, 0),
    openReports: reports.data?.length,
  };
}

/**
 * Coquille commune : menu latéral (clair pour l'enseignant, sombre pour
 * l'administrateur), réduit aux icônes sur tablette paysage et en tiroir
 * sur tablette portrait.
 */
export function StaffShell({ role }: { role: "teacher" | "admin" }) {
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);
  const navigate = useNavigate();
  const [navOpen, setNavOpen] = useState(false);
  const counts = useCounts(role);
  const base = role === "teacher" ? "/prof" : "/admin";

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

  const entries: NavEntry[] =
    role === "teacher"
      ? [
          { to: "/prof/tableau-de-bord", label: "Tableau de bord", icon: "grid" },
          { to: "/prof/catalogue", label: "Catalogue", icon: "layers" },
          { to: "/prof/classes", label: "Classes", icon: "users" },
          { to: "/prof/devoirs", label: "Devoirs", icon: "clipboard" },
          { to: "/prof/quiz", label: "Quiz", icon: "bolt" },
          { to: "/prof/corrections", label: "Corrections", icon: "check-sq", count: counts.corrections },
          { to: "/prof/pratique", label: "Pratique quotidienne", icon: "sun" },
          { to: "/prof/orchestre", label: "Orchestre", icon: "music" },
          { to: "/prof/arrangements", label: "Arrangements", icon: "folder" },
          { to: "/prof/lecteur", label: "Lecteur MusicXML", icon: "eye" },
          { to: "/prof/statistiques", label: "Statistiques", icon: "chart" },
          { to: "/prof/parametres", label: "Paramètres", icon: "gear" },
        ]
      : [
          { to: "/admin/feuilles-de-route", label: "Feuilles de route", icon: "route" },
          { to: "/admin/cours", label: "Cours", icon: "book" },
          { to: "/admin/ateliers", label: "Ateliers", icon: "headphones" },
          { to: "/admin/exercices", label: "Exercices et catégories", icon: "layers" },
          { to: "/admin/recueils", label: "Recueils", icon: "folder", count: counts.toVerify },
          { to: "/admin/instruments", label: "Instruments et sons", icon: "music" },
          { to: "/admin/enseignants", label: "Enseignants", icon: "users" },
          { to: "/admin/moderation", label: "Modération", icon: "flag", count: counts.openReports },
          { to: "/admin/statistiques", label: "Statistiques globales", icon: "chart" },
          { to: "/admin/journal", label: "Journal", icon: "history" },
        ];

  const close = () => setNavOpen(false);
  if (!user) return null;

  return (
    <ShellContext.Provider value={{ openNav: () => setNavOpen(true) }}>
      <div className={`shell ${navOpen ? "nav-open" : ""}`}>
        <a className="skip-link" href="#main">
          Aller au contenu
        </a>
        <aside className={`side ${role === "admin" ? "dark" : ""}`} aria-label="Navigation principale">
          <div className="brand">
            MusiKids <small>{role === "teacher" ? "Prof" : "Admin"}</small>
          </div>
          <nav className="col" style={{ gap: 2 }}>
            {entries.map((e) => (
              <NavLink key={e.to} to={e.to} className="nav-item" onClick={close} aria-label={e.count ? `${e.label}, ${String(e.count)}` : e.label} title={e.label}>
                <Icon name={e.icon} size={18} />
                <span className="label">{e.label}</span>
                {e.count ? <span className="count">{e.count}</span> : null}
              </NavLink>
            ))}
          </nav>
          {role === "teacher" && counts.classes.length > 0 && (
            <>
              <div className="side-sep" id="side-classes">
                Mes classes
              </div>
              <nav className="col" style={{ gap: 2 }} aria-labelledby="side-classes">
                {counts.classes.map((c) => (
                  <NavLink key={c.id} to={`/prof/classes/${c.id}`} className="nav-item sm" onClick={close}>
                    <span className="dot" style={{ background: CLASS_HEX[c.color] }} aria-hidden="true" />
                    <span className="label">{c.name}</span>
                  </NavLink>
                ))}
              </nav>
            </>
          )}
          <div className="side-foot">
            <Avatar name={user.displayName} tone={user.tone} />
            <div className="col min0 who-text">
              <b className="ell">{user.displayName}</b>
              <span className="ell">
                {role === "teacher" ? user.school : user.twoFactorEnabled ? "Administration · 2FA" : "Administration"}
                {role === "admin" && user.twoFactorEnabled && <Icon name="shield" size={11} />}
              </span>
            </div>
            <Menu
              label="Menu du compte"
              up
              align="left"
              entries={[
                { label: "Mon compte et sécurité", icon: "gear", onSelect: () => void navigate(`${base}/parametres`) },
                { kind: "sep" },
                { label: "Se déconnecter", icon: "logout", onSelect: () => void logout() },
              ]}
            />
          </div>
        </aside>
        {navOpen && <div className="nav-scrim" onClick={close} aria-hidden="true" />}
        <div className="main">
          <Outlet />
        </div>
      </div>
    </ShellContext.Provider>
  );
}

interface PageProps {
  title: ReactNode;
  crumb?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  bodyClassName?: string;
}

/** En-tête d'écran (titre, fil d'Ariane, actions) et zone défilante. */
export function Page({ title, crumb, actions, children, flush = false, bodyClassName = "" }: PageProps) {
  const { openNav } = useContext(ShellContext);
  return (
    <>
      <header className="mtop">
        <button type="button" className="ibtn bd menu-toggle" onClick={openNav} aria-label="Ouvrir le menu">
          <Icon name="grid" size={18} />
        </button>
        <div className="title">
          {crumb && <div className="crumb">{crumb}</div>}
          <h1>{title}</h1>
        </div>
        {actions && <div className="actions">{actions}</div>}
      </header>
      <main id="main" className={`mbody ${flush ? "flush" : ""} ${bodyClassName}`} tabIndex={-1}>
        {children}
      </main>
    </>
  );
}

/** Fil d'Ariane : « Classes › Jeudi 17 h ». */
export function Crumbs({ items }: { items: readonly { label: string; to?: string }[] }) {
  return (
    <>
      {items.map((item, i) => (
        <span key={i} className="row gap-4">
          {i > 0 && <Icon name="chev" size={12} />}
          {item.to ? <NavLink to={item.to} end>{item.label}</NavLink> : <span>{item.label}</span>}
        </span>
      ))}
    </>
  );
}
