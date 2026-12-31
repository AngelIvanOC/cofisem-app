// ============================================================
// movil/src/AppMovil.jsx
// App Android de ajustadores: inicio de sesión, barra superior con el
// estado de la alarma y las mismas pantallas de siniestros de la web.
// ============================================================
import { useCallback, useEffect, useState } from "react";
import { MemoryRouter } from "react-router-dom";
import Swal from "sweetalert2";
import { Bell, LogOut } from "lucide-react";
import { getState, subscribe, logout } from "../../src/auth";
import Login from "../../src/pages/Login";
import AjustadorSiniestros from "../../src/features/ajustador";
import logo from "../../src/assets/cofisem_logo_blanco.png";
import { Guardia, requisitos, vincularCelular } from "./guardia";
import PanelAlarma from "./PanelAlarma";

const PRIMERA_VEZ = "cofisem_alarma_configurada";

function useSesion() {
  const [estado, setEstado] = useState(getState);
  useEffect(() => subscribe(() => setEstado({ ...getState() })), []);
  return estado;
}

function Aviso({ titulo, texto, boton, onClick }) {
  return (
    <div className="h-full bg-[#13193a] flex flex-col justify-center px-8 text-center">
      <h1 className="text-lg font-bold text-white">{titulo}</h1>
      <p className="text-sm text-white/60 mt-1 mb-6">{texto}</p>
      <button onClick={onClick} className="w-full py-3.5 rounded-xl bg-white text-[#13193a] text-sm font-bold">
        {boton}
      </button>
    </div>
  );
}

async function salir() {
  await Guardia.desvincular();
  await logout();
}

export default function AppMovil() {
  const { session, usuario, rolNombre, error } = useSesion();

  if (session === null) return <MemoryRouter><Login enApp /></MemoryRouter>;
  if (error === "sin-perfil") {
    return <Aviso titulo="Sin perfil asignado" texto="Pide al administrador que revise tu usuario." boton="Cerrar sesión" onClick={salir} />;
  }
  if (error) {
    return <Aviso titulo="Sin conexión" texto="Revisa tu internet e intenta de nuevo. La alarma sigue activa." boton="Reintentar" onClick={() => window.location.reload()} />;
  }
  if (!rolNombre) return <div className="h-full bg-[#13193a]" />;
  if (rolNombre !== "AJUSTADOR") {
    return <Aviso titulo="Solo para ajustadores" texto="Tu usuario tiene otro perfil. Entra desde la página web." boton="Cerrar sesión" onClick={salir} />;
  }
  return <Casa key={usuario.id} usuario={usuario} />;
}

function Casa({ usuario }) {
  const [estado, setEstado] = useState(null);
  const [errorVinculo, setErrorVinculo] = useState(false);
  const [panel, setPanel] = useState(false);
  const [abrir, setAbrir] = useState(null); // { id } del siniestro marcado como enterado

  const revisar = useCallback(async () => {
    try {
      await vincularCelular(usuario.id);
      setErrorVinculo(false);
    } catch (e) {
      console.error("No se pudo vincular el celular:", e);
      setErrorVinculo(true);
    }
    setEstado(await Guardia.estado());
    // La primera vez se muestran los permisos sin que tenga que buscarlos.
    if (!localStorage.getItem(PRIMERA_VEZ)) {
      localStorage.setItem(PRIMERA_VEZ, "1");
      setPanel(true);
    }
  }, [usuario.id]);

  // Al abrir, al volver de Ajustes y cada 10 s mientras está en pantalla.
  useEffect(() => {
    const siVisible = () => { if (document.visibilityState === "visible") revisar(); };
    siVisible();
    const cada = setInterval(siVisible, 10_000);
    document.addEventListener("visibilitychange", siVisible);
    return () => { clearInterval(cada); document.removeEventListener("visibilitychange", siVisible); };
  }, [revisar]);

  // Enterado en la alarma → abrir ese siniestro.
  useEffect(() => {
    const recoger = async () => {
      const { id } = await Guardia.siniestroPorAbrir();
      if (id) { setPanel(false); setAbrir({ id }); }
    };
    const oyente = Guardia.addListener("abrirSiniestro", recoger);
    recoger();
    return () => { oyente.then((o) => o.remove()); };
  }, []);

  const faltan = estado ? requisitos(estado).filter((r) => r.listo === false) : [];

  const confirmarSalida = async () => {
    const { isConfirmed } = await Swal.fire({
      title: "¿Cerrar sesión?",
      text: "Este celular dejará de sonar cuando te asignen un siniestro.",
      showCancelButton: true,
      confirmButtonText: "Cerrar sesión",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#13193a",
    });
    if (isConfirmed) salir();
  };

  const activa = !!estado?.conectada && !errorVinculo;

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white">
      <header className="shrink-0 flex items-center gap-2.5 px-4 h-14 bg-[#13193a]">
        <img src={logo} alt="Cofisem" className="h-7" />
        <div className="flex-1 min-w-0">
          <p className="text-white font-bold text-sm leading-none truncate">
            {[usuario.nombre, usuario.apellido].filter(Boolean).join(" ")}
          </p>
          <p className="text-white/60 text-[11px] leading-none mt-1">
            {!estado ? "Conectando..." : activa ? "Alarma activa" : "Alarma sin conexión"}
          </p>
        </div>
        <button onClick={() => setPanel(true)} aria-label="Alarma" className="w-10 h-10 rounded-lg flex items-center justify-center text-white active:bg-white/10">
          <Bell className="w-5 h-5" />
        </button>
        <button onClick={confirmarSalida} aria-label="Cerrar sesión" className="w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-white active:bg-white/10">
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      {faltan.length > 0 && (
        <button onClick={() => setPanel(true)} className="shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 border-b border-gray-100 text-left">
          <span className="text-xs font-semibold text-amber-700">
            {faltan.length === 1 ? "Falta un permiso" : `Faltan ${faltan.length} permisos`} para que la alarma suene siempre
          </span>
          <span className="text-xs font-bold text-[#13193a] shrink-0">Activar</span>
        </button>
      )}

      <main className="flex-1 min-h-0">
        <AjustadorSiniestros enApp abrir={abrir} />
      </main>

      {panel && estado && <PanelAlarma estado={estado} activa={activa} onRevisar={revisar} onCerrar={() => setPanel(false)} />}
    </div>
  );
}
