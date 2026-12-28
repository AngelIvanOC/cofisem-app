import { createRoot } from "react-dom/client";
import { App as Sistema } from "@capacitor/app";
import "./movil.css";
import { initAuth } from "../../src/auth";
import { ejecutarAtras } from "../../src/shared/useAtras";
import { atraparDescargas } from "./archivos";
import AppMovil from "./AppMovil";

atraparDescargas();
// Atrás cierra lo último que se abrió; en la lista deja la app en segundo plano.
Sistema.addListener("backButton", () => {
  if (!ejecutarAtras()) Sistema.minimizeApp();
});

createRoot(document.getElementById("root")).render(<AppMovil />);
initAuth();
