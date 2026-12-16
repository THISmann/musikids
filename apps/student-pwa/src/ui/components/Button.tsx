import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import { Icon, type IconName } from "./Icon";

type Variant = "primary" | "soft" | "outline" | "ghost" | "pill";

interface CommonProps {
  variant?: Variant;
  block?: boolean;
  icon?: IconName;
  children: ReactNode;
}

function classes(variant: Variant, block: boolean, extra = "") {
  return `btn btn-${variant}${block ? " btn-block" : ""}${extra ? ` ${extra}` : ""}`;
}

export function Button({
  variant = "primary",
  block = false,
  icon,
  children,
  className,
  type = "button",
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={classes(variant, block, className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant = "primary", block = false, icon, children, className, ...rest }: CommonProps & LinkProps) {
  return (
    <Link className={classes(variant, block, className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Obligatoire : un bouton icône doit avoir un nom accessible. */
  label: string;
  tone?: "default" | "primary" | "soft" | "white";
  large?: boolean;
}

export function IconButton({ icon, label, tone = "default", large = false, className = "", type = "button", ...rest }: IconButtonProps) {
  const toneClass = tone === "default" ? "" : tone;
  return (
    <button type={type} className={`icon-btn ${toneClass} ${large ? "lg" : ""} ${className}`.trim()} aria-label={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}
