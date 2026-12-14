import "@fontsource/fraunces/latin-400.css";
import "@fontsource/nunito-sans/latin-400.css";
import "@fontsource/nunito-sans/latin-600.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";
import { Notifications } from "./Notifications";
import { Verrou } from "./Verrou";

createRoot(document.getElementById("racine")!).render(
  <StrictMode>
    <Notifications>
      <Verrou>
        <App />
      </Verrou>
    </Notifications>
  </StrictMode>,
);
