import { HOME_BY_ROLE, safeReturnPath } from "./guards";

describe("safeReturnPath (pas de redirection ouverte)", () => {
  it("garde un chemin interne de l'espace du rôle", () => {
    expect(safeReturnPath("/prof/classes/c1?onglet=eleves", "teacher")).toBe("/prof/classes/c1?onglet=eleves");
    expect(safeReturnPath("/admin/recueils", "admin")).toBe("/admin/recueils");
  });

  it("refuse l'espace d'un autre rôle", () => {
    expect(safeReturnPath("/admin/enseignants", "teacher")).toBe(HOME_BY_ROLE.teacher);
    expect(safeReturnPath("/prof/classes", "admin")).toBe(HOME_BY_ROLE.admin);
  });

  it("refuse les URL externes et les chemins piégés", () => {
    for (const from of ["https://evil.example/prof/", "//evil.example/prof/", "/prof/\\evil.example", "javascript:alert(1)", 42, null, undefined]) {
      expect(safeReturnPath(from, "teacher")).toBe(HOME_BY_ROLE.teacher);
    }
  });
});
