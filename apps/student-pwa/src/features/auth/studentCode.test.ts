import { codeFromQr, formatStudentCode, isStudentCode } from "./studentCode";

describe("code élève", () => {
  it("met en forme la saisie (lettres, tiret, 4 chiffres)", () => {
    expect(formatStudentCode("le")).toBe("LE");
    expect(formatStudentCode("lea48")).toBe("LEA-48");
    expect(formatStudentCode("l e a - 4 8 2 1 9")).toBe("LEA-4821");
    expect(formatStudentCode("le4a")).toBe("LE");
  });

  it("valide le format exact", () => {
    expect(isStudentCode("LEA-4821")).toBe(true);
    expect(isStudentCode("LEA-482")).toBe(false);
    expect(isStudentCode("lea-4821")).toBe(false);
  });

  it("extrait le code d'un QR (texte ou lien)", () => {
    expect(codeFromQr("https://eleve.musikids.fr/c/lea-4821")).toBe("LEA-4821");
    expect(codeFromQr("bonjour")).toBeNull();
  });
});
