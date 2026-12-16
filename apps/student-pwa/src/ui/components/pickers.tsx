import type { Avatar, SecretImage } from "../../services/api/contracts";
import { Icon } from "./Icon";
import { IMAGE_STYLE } from "./imageStyles";

/** Grille des 9 images secrètes ; l'ordre de sélection compte. */
export function SecretGrid({
  images,
  selected,
  onPick,
  disabled = false,
  showOrder = true,
}: {
  images: readonly SecretImage[];
  selected: readonly SecretImage[];
  onPick: (image: SecretImage) => void;
  disabled?: boolean;
  showOrder?: boolean;
}) {
  return (
    <div className="secret-grid" role="group" aria-label="Images secrètes">
      {images.map((image) => {
        const order = selected.indexOf(image);
        const style = IMAGE_STYLE[image];
        return (
          <button
            key={image}
            type="button"
            className={`secret ${style.bg} c-${image}`}
            aria-pressed={order >= 0}
            aria-label={order >= 0 && showOrder ? `${style.label}, image ${order + 1}` : style.label}
            disabled={disabled}
            onClick={() => onPick(image)}
          >
            <Icon name={image} />
            {order >= 0 && showOrder && (
              <span className="step-badge" aria-hidden="true">
                {order + 1}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Pastilles « 1 2 _ » qui montrent combien d'images ont été touchées. */
export function SecretProgress({ count, total = 3 }: { count: number; total?: number }) {
  return (
    <span className="row gap-4" aria-label={`${count} image${count > 1 ? "s" : ""} sur ${total}`}>
      {Array.from({ length: total }, (_, i) =>
        i < count ? (
          <span key={i} className="avatar xs" style={{ background: "var(--teal-600)", color: "#fff" }} aria-hidden="true">
            {i + 1}
          </span>
        ) : (
          <span key={i} className="avatar xs" style={{ border: "2px dashed var(--ink-300)", background: "#fff" }} aria-hidden="true" />
        ),
      )}
    </span>
  );
}

const AVATAR_BG: Record<Avatar, string> = {
  leaf: "a-mint", fish: "a-peach", heart: "a-pink", sun: "a-sand", moon: "a-lilac", music: "a-mint", star: "a-sand", cloud: "a-grey",
};

export function AvatarBadge({ avatar, size = "md", label }: { avatar: Avatar; size?: "sm" | "md" | "lg"; label?: string }) {
  return (
    <span className={`avatar ${size === "md" ? "" : size} ${AVATAR_BG[avatar]} c-${avatar}`} role={label ? "img" : undefined} aria-label={label}>
      <Icon name={avatar} size={size === "sm" ? "sm" : size === "lg" ? "lg" : "md"} />
    </span>
  );
}
