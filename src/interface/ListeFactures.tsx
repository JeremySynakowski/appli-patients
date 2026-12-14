import type { Aller } from "./App";
import { FacturesFiltrees } from "./FacturesFiltrees";

export function ListeFactures({ aller }: { aller: Aller }) {
  return (
    <>
      <h1>Factures</h1>
      <FacturesFiltrees aller={aller} />
    </>
  );
}
