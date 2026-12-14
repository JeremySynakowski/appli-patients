import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

const Notifier = createContext<(message: string) => void>(() => {});

/** Dire à voix douce qu'une action a abouti : « Séance enregistrée ». Disparaît seule. */
export const useNotifier = () => useContext(Notifier);

const duree = 4000;

export function Notifications({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const minuteur = useRef<number | undefined>(undefined);
  const notifier = useCallback((texte: string) => {
    window.clearTimeout(minuteur.current);
    setMessage(texte);
    minuteur.current = window.setTimeout(() => setMessage(""), duree);
  }, []);
  useEffect(() => () => window.clearTimeout(minuteur.current), []);

  return (
    <Notifier.Provider value={notifier}>
      {children}
      {/* La zone existe toujours : un lecteur d'écran annonce ce qui s'y écrit. */}
      <div className="notification" role="status" aria-live="polite">
        {message && (
          <>
            <span>{message}</span>
            <button className="lien" aria-label="Fermer la notification" onClick={() => setMessage("")}>
              ×
            </button>
          </>
        )}
      </div>
    </Notifier.Provider>
  );
}
