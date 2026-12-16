import type { Canon, Collection, Course, Instrument, QuestionBank, Roadmap } from "@musikids/contracts/staff/admin";
import type { CourseModule, WorkshopTheme } from "@musikids/contracts/student/contracts";
import type { CategoryRow, ExerciseRow, ThemeRow } from "@musikids/demo-data/staff/state";
import { DocTable, docTableSql, type Migration } from "@musikids/service-kit/db";
import { OUTBOX_SQL } from "@musikids/service-kit/outbox";
import type { UnitOfWork } from "@musikids/service-kit/uow";

export interface FavoritesRow {
  /** Identifiant de l'enseignant. */
  id: string;
  categoryIds: string[];
}

export interface LastGivenRow {
  /** `teacherId:categoryId` */
  id: string;
  teacherId: string;
  label: string;
}

/** Tables du service : une ligne par agrégat, le document complet en `jsonb`. */
export const tables = {
  themes: new DocTable<ThemeRow>("themes"),
  categories: new DocTable<CategoryRow>("categories", { theme_id: (r) => r.themeId }),
  exercises: new DocTable<ExerciseRow>("exercises", { category_id: (r) => r.categoryId }),
  roadmaps: new DocTable<Roadmap>("roadmaps"),
  courses: new DocTable<Course>("courses"),
  banks: new DocTable<QuestionBank>("banks"),
  collections: new DocTable<Collection>("collections"),
  canons: new DocTable<Canon>("canons"),
  instruments: new DocTable<Instrument>("instruments"),
  favorites: new DocTable<FavoritesRow>("favorites"),
  lastGiven: new DocTable<LastGivenRow>("last_given", { teacher_id: (r) => r.teacherId }),
  modules: new DocTable<CourseModule>("student_modules"),
  workshops: new DocTable<WorkshopTheme>("student_workshops"),
};

export const migrations: Migration[] = [
  {
    id: "001_init",
    sql: [
      docTableSql("themes"),
      docTableSql("categories", { theme_id: "text NOT NULL" }),
      docTableSql("exercises", { category_id: "text NOT NULL" }),
      docTableSql("roadmaps"),
      docTableSql("courses"),
      docTableSql("banks"),
      docTableSql("collections"),
      docTableSql("canons"),
      docTableSql("instruments"),
      docTableSql("favorites"),
      docTableSql("last_given", { teacher_id: "text NOT NULL" }),
      docTableSql("student_modules"),
      docTableSql("student_workshops"),
      OUTBOX_SQL,
    ].join("\n"),
  },
];

/** Verrou consultatif des écritures du service. */
export const CONTENT_LOCK = 41_002;

/**
 * Accès paresseux aux agrégats d'une requête : chaque table n'est lue
 * qu'une fois, et les modifications sont écrites par l'unité de travail.
 */
export class ContentState {
  readonly uow: UnitOfWork;

  constructor(uow: UnitOfWork) {
    this.uow = uow;
  }

  themes() {
    return this.uow.load(tables.themes);
  }
  categories() {
    return this.uow.load(tables.categories);
  }
  exercises() {
    return this.uow.load(tables.exercises);
  }
  roadmaps() {
    return this.uow.load(tables.roadmaps);
  }
  courses() {
    return this.uow.load(tables.courses);
  }
  banks() {
    return this.uow.load(tables.banks);
  }
  collections() {
    return this.uow.load(tables.collections);
  }
  canons() {
    return this.uow.load(tables.canons);
  }
  instruments() {
    return this.uow.load(tables.instruments);
  }
  modules() {
    return this.uow.load(tables.modules);
  }
  workshops() {
    return this.uow.load(tables.workshops);
  }

  async favorites(teacherId: string): Promise<FavoritesRow> {
    const rows = await this.uow.load(tables.favorites, { id: teacherId });
    let row = rows[0];
    if (!row) {
      row = { id: teacherId, categoryIds: [] };
      rows.push(row);
    }
    return row;
  }

  async lastGiven(teacherId: string): Promise<LastGivenRow[]> {
    return this.uow.load(tables.lastGiven, { teacher_id: teacherId });
  }
}
