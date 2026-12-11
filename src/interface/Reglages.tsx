import { ChangerCode } from "./ChangerCode";
import { FormulairePraticien } from "./FormulairePraticien";
import { Sauvegarde } from "./Sauvegarde";

export function Reglages({ apresSauvegarde }: { apresSauvegarde: () => void }) {
  return (
    <>
      <h1>Réglages</h1>
      <FormulairePraticien />
      <Sauvegarde apresSauvegarde={apresSauvegarde} />
      <ChangerCode />
    </>
  );
}
