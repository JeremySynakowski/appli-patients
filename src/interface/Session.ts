import { createContext, useContext } from "react";
import type { Compte } from "../coeur/types";

export const Session = createContext<{ compte: Compte; deconnecter: () => void } | null>(null);

/**
 * Qui est connecté. Sert à masquer ce qui lui est interdit ; le refus, lui, vient
 * du cœur métier.
 */
export function useSession() {
  const session = useContext(Session)!;
  return { ...session, estAdmin: session.compte.role === "admin" };
}
