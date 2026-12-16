import { useEffect, useRef, type ReactNode } from "react";

/**
 * Feuille modale bâtie sur `<dialog>` : focus piégé, touche Échap et
 * fond inerte gérés nativement par le navigateur.
 */
export function BottomSheet({
  open,
  onClose,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    // Le clic sur le fond n'est qu'un raccourci : Échap ferme déjà le <dialog> au clavier.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(e) => {
        // Un toucher sur le fond (hors du contenu) ferme la feuille.
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="grabber" aria-hidden="true" />
      {children}
    </dialog>
  );
}
