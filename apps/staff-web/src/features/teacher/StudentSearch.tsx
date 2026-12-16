import { useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { ClassDetail } from "../../services/api/contracts/classes";
import { callApi } from "../../services/useApi";
import { Icon } from "../../ui/components/Icon";
import { Avatar } from "../../ui/components/primitives";

interface Hit {
  studentId: string;
  firstName: string;
  code: string;
  tone: string;
  classId: string;
  className: string;
}

/** Recherche d'un élève (prénom ou code) dans toutes les classes de l'enseignant. */
export function StudentSearch() {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<Hit[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const loading = useRef(false);
  const navigate = useNavigate();
  const listId = useId();

  async function ensureIndex() {
    if (index || loading.current) return;
    loading.current = true;
    try {
      const classes = await callApi("teacher.classes", {});
      const details: ClassDetail[] = await Promise.all(classes.map((c) => callApi("teacher.class", { classId: c.id })));
      setIndex(details.flatMap((c) => c.students.map((s) => ({ studentId: s.id, firstName: s.firstName, code: s.code, tone: s.tone, classId: c.id, className: c.name }))));
    } finally {
      loading.current = false;
    }
  }

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    if (!q || !index) return [];
    return index
      .filter((h) => h.firstName.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").startsWith(q) || h.code.toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, index]);

  const go = (hit: Hit) => {
    setOpen(false);
    setQuery("");
    void navigate(`/prof/classes/${hit.classId}?eleve=${encodeURIComponent(hit.studentId)}`);
  };

  return (
    <div className="search-box" style={{ position: "relative", width: 280 }}>
      <div className="input pill">
        <Icon name="search" size={16} />
        <input
          type="search"
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="Chercher un élève"
          placeholder="Chercher un élève…"
          value={query}
          maxLength={40}
          onFocus={() => void ensureIndex()}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, hits.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && hits[active]) {
              e.preventDefault();
              go(hits[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
      </div>
      {open && query.trim() && (
        <div className="menu" id={listId} role="listbox" aria-label="Élèves trouvés" style={{ left: 0, right: 0, top: "calc(100% + 6px)", minWidth: 0 }}>
          {hits.length === 0 ? (
            <div className="menu-note">{index ? "Aucun élève trouvé" : "Chargement…"}</div>
          ) : (
            hits.map((h, i) => (
              <div
                key={h.studentId}
                role="option"
                aria-selected={i === active}
                tabIndex={-1}
                className="row gap-8"
                style={{ padding: "6px 8px", borderRadius: 8, cursor: "pointer", background: i === active ? "var(--ink-100)" : undefined }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(h);
                }}
              >
                <Avatar name={h.firstName} tone={h.tone} size={26} />
                <span className="grow t13">{h.firstName}</span>
                <span className="t11 muted">{h.className}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
