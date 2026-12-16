import { Link } from "react-router";
import type { ClassItem } from "../../services/api/contracts";
import { Icon } from "../../ui/components/Icon";
import { dueLabel } from "../shared/format";
import { ITEM_ICON, itemLink } from "./classItems";

export function ClassItemRow({ item }: { item: ClassItem }) {
  const style = ITEM_ICON[item.kind];
  const link = itemLink(item);
  const chip =
    item.status === "graded" ? (
      <span className="chip sm success">Corrigé {item.grade}</span>
    ) : item.status === "submitted" ? (
      <span className="chip sm soft">Rendu</span>
    ) : item.status === "upcoming" ? (
      <span className="chip sm soft">Bientôt</span>
    ) : item.kind === "live" || item.kind === "team" ? (
      <span className="chip sm on">En direct</span>
    ) : (
      <span className="chip sm soft">{dueLabel(item.dueAt)}</span>
    );
  const content = (
    <>
      <span className={`avatar ${style.bg}`} style={{ color: style.color }} aria-hidden="true">
        <Icon name={style.icon} />
      </span>
      <span className="meta">
        <b>{item.title}</b>
        <span>{item.subtitle}</span>
      </span>
      {chip}
    </>
  );
  return link && item.status === "todo" ? (
    <Link to={link} className="list-row">
      {content}
    </Link>
  ) : (
    <div className="list-row">{content}</div>
  );
}
