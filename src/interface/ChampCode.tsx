/** Saisie d'un code à 4 chiffres, masquée. */
export function ChampCode({ nom, libelle, focus }: { nom: string; libelle: string; focus?: boolean }) {
  return (
    <label>
      {libelle}
      <input
        name={nom}
        type="password"
        inputMode="numeric"
        pattern="\d{4}"
        title="4 chiffres"
        maxLength={4}
        required
        autoFocus={focus}
        autoComplete="off"
      />
    </label>
  );
}
