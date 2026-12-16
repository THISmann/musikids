import { useId, type InputHTMLAttributes, type ReactNode, type Ref, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icon, type IconName } from "./Icon";

interface FieldShellProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: (ids: { input: string; describedBy: string | undefined }) => ReactNode;
  className?: string;
}

function FieldShell({ label, hint, error, children, className = "" }: FieldShellProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`field ${className}`}>
      <label htmlFor={`${id}-input`}>{label}</label>
      {children({ input: `${id}-input`, describedBy })}
      {hint && !error && (
        <span id={hintId} className="hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  icon?: IconName;
  hint?: ReactNode;
  error?: string | null;
  trailing?: ReactNode;
  pill?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function TextField({ label, value, onChange, icon, hint, error, trailing, pill, className, ref, ...rest }: InputProps) {
  return (
    <FieldShell label={label} hint={hint} error={error ?? null} className={className}>
      {({ input, describedBy }) => (
        <div className={`input ${error ? "invalid" : ""} ${pill ? "pill" : ""}`}>
          {icon && <Icon name={icon} size={16} />}
          <input
            ref={ref}
            id={input}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            {...rest}
          />
          {trailing}
        </div>
      )}
    </FieldShell>
  );
}

type SelectProps<T extends string> = Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "value"> & {
  label: ReactNode;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  hint?: ReactNode;
  error?: string | null;
};

export function SelectField<T extends string>({ label, value, onChange, options, hint, error, className, ...rest }: SelectProps<T>) {
  return (
    <FieldShell label={label} hint={hint} error={error ?? null} className={className}>
      {({ input, describedBy }) => (
        <div className={`input select ${error ? "invalid" : ""}`}>
          <select id={input} value={value} onChange={(e) => onChange(e.target.value as T)} aria-describedby={describedBy} {...rest}>
            {options.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </option>
            ))}
          </select>
          <Icon name="chev" size={14} className="chev-down" style={{ color: "var(--ink-600)", pointerEvents: "none" }} />
        </div>
      )}
    </FieldShell>
  );
}

type AreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value"> & {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: string | null;
  code?: boolean;
};

export function TextArea({ label, value, onChange, hint, error, code, className, maxLength, ...rest }: AreaProps) {
  return (
    <FieldShell label={label} hint={hint ?? (maxLength ? `${String(value.length)} / ${String(maxLength)}` : undefined)} error={error ?? null} className={className}>
      {({ input, describedBy }) => (
        <textarea
          id={input}
          className={`area ${code ? "code" : ""}`}
          value={value}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          spellCheck={!code}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

/** Petit sélecteur compact sans libellé visible (barres d'outils). */
export function InlineSelect<T extends string>({
  value,
  onChange,
  options,
  label,
  width,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  label: string;
  width?: number;
}) {
  return (
    <div className="input select" style={{ width, height: 34 }}>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} aria-label={label}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chev" size={14} className="chev-down" style={{ color: "var(--ink-600)", pointerEvents: "none" }} />
    </div>
  );
}

export function Checkbox({ checked, onChange, children, disabled }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className="check-row t13">
      <input type="checkbox" className="cb" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}
