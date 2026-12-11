import { expect, test } from "vitest";
import { prochaineVersion } from "../scripts/version";

test("la première version publiée est la 0.1.0", () => {
  expect(prochaineVersion(null, ["Socle de l'application (#16)"])).toBe("0.1.0");
});

test.each(["Correctif : date mal affichée", "Correction de la recherche", "Fix du menu", "correctif minuscule"])(
  "un titre « %s » ne change que le dernier chiffre",
  (titre) => {
    expect(prochaineVersion("1.4.2", [titre])).toBe("1.4.3");
  },
);

test("un autre titre change le chiffre du milieu et remet le dernier à zéro", () => {
  expect(prochaineVersion("1.4.2", ["Ajouter les fiches patients (#17)"])).toBe("1.5.0");
});

test.each(["Ajouter un correctif automatique", "Fixer le tarif par défaut", "Corrections multiples"])(
  "« %s » n'est pas un correctif",
  (titre) => {
    expect(prochaineVersion("1.4.2", [titre])).toBe("1.5.0");
  },
);

test("si plusieurs changements attendent, une nouveauté l'emporte sur les correctifs", () => {
  expect(prochaineVersion("1.4.2", ["Correctif A", "Ajouter la recherche", "Fix B"])).toBe("1.5.0");
});

test("sans changement depuis la dernière version, il n'y a rien à publier", () => {
  expect(prochaineVersion("1.4.2", [])).toBeNull();
});
