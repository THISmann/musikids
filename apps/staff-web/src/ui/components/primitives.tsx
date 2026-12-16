import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export const CLASS_COLORS: Record<string, string> = {
  teal: "var(--c-teal)",
  peach: "var(--c-peach)",
  lilac: "var(--c-lilac)",
  sand: "var(--c-sand)",
  pink: "var(--c-pink)",
};

/** Fond pastel associé à une couleur de classe (cartes, colonnes d'équipe). */
export const CLASS_TONES: Record<string, string> = { teal: "mint", peach: "peach", lilac: "lilac", sand: "sand", pink: "pink" };

export function Avatar({ name, tone, size = 34, crown = false }: { name: string; tone: string; size?: number; crown?: boolean }) {
  return (
    <span className={`avatar a-${tone}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.4), position: crown ? "relative" : undefined }} aria-hidden="true">
      {name.charAt(0)}
      {crown && (
        <Icon name="crown" size={14} style={{ position: "absolute", top: -9, right: -4, color: "var(--crown)" }} />
      )}
    </span>
  );
}

export type TagTone = "ok" | "warn" | "err" | "info" | "grey" | "lilac" | "peach" | "dark" | "white";

export function Tag({ tone = "grey", icon, children, style }: { tone?: TagTone; icon?: IconName; children: ReactNode; style?: CSSProperties }) {
  return (
    <span className={`tag ${tone}`} style={style}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

export function Bar({ value, width = 80, tone, label }: { value: number; width?: number | "fluid"; tone?: "warn" | "err"; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <span
      className={`bar ${width === "fluid" ? "fluid" : ""}`}
      style={width === "fluid" ? undefined : { width }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label}
    >
      <i className={tone} style={{ width: `${String(pct)}%` }} />
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      className="toggle"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  );
}

/** Ligne « libellé + interrupteur », le libellé est cliquable. */
export function SwitchRow({
  checked,
  onChange,
  children,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="row between gap-12">
      <div className="col min0">
        <span className="t13">{children}</span>
        {hint && <span className="t11 muted">{hint}</span>}
      </div>
      <Toggle checked={checked} onChange={onChange} label={typeof children === "string" ? children : "Activer"} disabled={disabled ?? false} />
    </div>
  );
}

export function Seg<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="row gap-8 muted" role="status">
      <span className="spinner" aria-hidden="true" />
      {label ? <span>{label}</span> : <span className="visually-hidden">Chargement…</span>}
    </span>
  );
}

export function Skeleton({ height = 80, width = "100%" }: { height?: number; width?: number | string }) {
  return <div className="skeleton" style={{ height, width }} aria-hidden="true" />;
}

/** Squelette d'un écran pendant le chargement. */
export function PageSkeleton() {
  return (
    <div className="col gap-16" aria-busy="true">
      <span className="visually-hidden" role="status">
        Chargement…
      </span>
      <Skeleton height={86} />
      <div className="grid2">
        <Skeleton height={240} />
        <Skeleton height={240} />
      </div>
    </div>
  );
}

export function Empty({ icon = "info", title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="arch a-mint" style={{ width: 52, height: 52, display: "grid", placeItems: "center" }}>
        <Icon name={icon} />
      </span>
      <b className="fw5 t14">{title}</b>
      {children && <div className="t12 muted">{children}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="note pink" role="alert">
      <Icon name="alert" size={16} />
      <span className="grow">{message}</span>
      {onRetry && (
        <button type="button" className="link" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}

export function Note({ tone = "sand", icon = "info", children }: { tone?: "sand" | "mint" | "pink"; icon?: IconName; children: ReactNode }) {
  return (
    <div className={`note ${tone}`}>
      <Icon name={icon} size={16} />
      <span>{children}</span>
    </div>
  );
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  className = "",
  style,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <section className={`wcard ${className}`} style={style}>
      {(title || actions) && (
        <div className="card-head">
          <div className="min0">
            {title && <h3>{title}</h3>}
            {subtitle && <div className="t-cap muted mt-4">{subtitle}</div>}
          </div>
          {actions && <div className="row gap-8 none">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Kpi({
  icon,
  value,
  label,
  detail,
  background = "#fff",
  bordered = false,
}: {
  icon: IconName;
  value: ReactNode;
  label: ReactNode;
  detail?: ReactNode;
  background?: string;
  bordered?: boolean;
}) {
  return (
    <div className="kpi" style={{ background, border: bordered ? "1px solid var(--card-line)" : undefined }}>
      <div className="k-ic" style={bordered ? { background: "var(--mint-100)" } : undefined}>
        <Icon name={icon} size={19} />
      </div>
      <div className="col">
        <b>{value}</b>
        <span>{label}</span>
        {detail && <span className="t11 muted2">{detail}</span>}
      </div>
    </div>
  );
}

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <span className="dot" style={{ background: CLASS_COLORS[color] ?? color, width: size, height: size }} aria-hidden="true" />;
}

/** Étoiles de notation (lecture seule ou modifiables). */
export function Stars({ value, onChange, max = 5 }: { value: number; onChange?: (value: number) => void; max?: number }) {
  return (
    <div className="row gap-4" role={onChange ? "radiogroup" : "img"} aria-label={`${String(value)} étoile(s) sur ${String(max)}`}>
      {Array.from({ length: max }, (_, i) => {
        const on = i < value;
        const star = <Icon name="star" size={22} style={{ color: on ? "var(--crown)" : "var(--ink-300)" }} />;
        return onChange ? (
          <button key={i} type="button" role="radio" aria-checked={i + 1 === value} aria-label={`${String(i + 1)} étoile${i ? "s" : ""}`} onClick={() => onChange(i + 1 === value ? 0 : i + 1)}>
            {star}
          </button>
        ) : (
          <span key={i}>{star}</span>
        );
      })}
    </div>
  );
}
