import { ChangerCode } from "./ChangerCode";
import { Sauvegarde } from "./Sauvegarde";

export function Reglages({ apresSauvegarde }: { apresSauvegarde: () => void }) {
  return (
    <>
      <h1>Réglages</h1>
      <Sauvegarde apresSauvegarde={apresSauvegarde} />
      <ChangerCode />
    </>
  );
}
