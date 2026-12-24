// ============================================================
// /inspeccion/:token — autoinspección del cliente (pública, sin login)
// Bienvenida y términos → permiso de cámara → datos → mapa del
// vehículo → captura por ángulo → revisión → envío.
// Si sale a medias, al volver continúa donde se quedó.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import QRCode from "qrcode";
import {
  Loader2, Camera, ShieldCheck, Clock, CheckCircle2, XCircle, AlertTriangle, MapPin, ChevronLeft, RotateCcw,
} from "lucide-react";
import { apiAutoinspeccion, subirFotoFirmada, fmtFechaHora } from "../../services/inspecciones";
import { labelAngulo } from "./angulos";
import MapaVehiculo from "./MapaVehiculo";
import CamaraGuiada from "./CamaraGuiada";

const MARCA = "#13193a";

const esCelular = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

function Pantalla({ children, ancho = "max-w-md" }) {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-[#13193a] text-white px-5 py-4">
        <div className={`${ancho} mx-auto flex items-center justify-between`}>
          <div>
            <p className="font-black tracking-wide leading-none">COFISEM</p>
            <p className="text-[11px] text-white/60 mt-0.5">Autoinspección vehicular</p>
          </div>
          <Camera className="w-5 h-5 text-white/60" />
        </div>
      </header>
      <main className={`flex-1 w-full ${ancho} mx-auto p-5`}>{children}</main>
    </div>
  );
}

function Estado({ icon: Icon, color, titulo, texto, children }) {
  return (
    <Pantalla>
      <div className="flex flex-col items-center text-center gap-3 pt-12">
        <div className={`w-16 h-16 rounded-full flex items-center justify-center ${color}`}>
          <Icon className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-gray-800">{titulo}</h1>
        <p className="text-sm text-gray-500 leading-relaxed">{texto}</p>
        {children}
      </div>
    </Pantalla>
  );
}

const BtnPrimario = ({ children, className = "", ...p }) => (
  <button
    {...p}
    className={`w-full py-3.5 rounded-xl bg-[#13193a] text-white font-bold disabled:opacity-40 flex items-center justify-center gap-2 ${className}`}
  >
    {children}
  </button>
);

export default function Autoinspeccion() {
  const { token } = useParams();
  const [ins, setIns] = useState(null);
  const [fotos, setFotos] = useState({}); // angulo → { url, tomada_en }
  const [paso, setPaso] = useState("cargando");
  const [error, setError] = useState(null);
  const [angulo, setAngulo] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [continuarAqui, setContinuarAqui] = useState(false);
  const ubicacion = useRef(null);

  const cargar = useCallback(async () => {
    try {
      const r = await apiAutoinspeccion(token, "obtener");
      setIns(r.inspeccion);
      setFotos(Object.fromEntries((r.fotos ?? []).map((f) => [f.angulo, f])));
      const e = r.inspeccion.estatus;
      if (e === "inspeccionado") setPaso("enviado");
      else if (e === "expirado" || e === "cancelado") setPaso(e);
      else if (r.inspeccion.terminos_aceptados) setPaso("mapa");
      else setPaso("bienvenida");
    } catch (e) {
      setPaso(e.status === 404 ? "no_encontrada" : "error");
      setError(e.message);
    }
  }, [token]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Ubicación opcional: se pide una vez y se refresca en cada foto.
  const pedirUbicacion = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => (ubicacion.current = { latitud: p.coords.latitude, longitud: p.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 5 * 60_000, timeout: 10_000 },
    );
  }, []);

  useEffect(() => {
    if (paso === "mapa") pedirUbicacion();
  }, [paso, pedirUbicacion]);

  function manejarErrorVigencia(e) {
    if (["expirado", "cancelado", "inspeccionado"].includes(e.codigo)) {
      if (e.datos?.inspeccion) setIns(e.datos.inspeccion);
      setAngulo(null);
      setPaso(e.codigo === "inspeccionado" ? "enviado" : e.codigo);
      return true;
    }
    return false;
  }

  async function subirFoto(blob, validacion) {
    const a = angulo;
    try {
      const firma = await apiAutoinspeccion(token, "firmar_subida", { angulo: a });
      await subirFotoFirmada(firma.path, firma.token, blob);
      pedirUbicacion();
      const r = await apiAutoinspeccion(token, "registrar_foto", {
        angulo: a,
        tomada_en: new Date().toISOString(),
        ...(ubicacion.current ?? {}),
        validacion,
      });
      setFotos((f) => ({ ...f, [a]: { angulo: a, url: r.url ?? URL.createObjectURL(blob), tomada_en: new Date().toISOString() } }));
      setAngulo(null);
    } catch (e) {
      if (manejarErrorVigencia(e)) return;
      throw e;
    }
  }

  async function finalizar() {
    setEnviando(true);
    setError(null);
    try {
      // El informe PDF queda listo para la póliza. Si el celular no puede
      // armarlo, la inspección se envía igual y lo genera la app del agente.
      try {
        const { subirInformeCliente } = await import("../../services/inspeccionPDF");
        await Promise.race([
          subirInformeCliente(token, ins),
          new Promise((_, no) => setTimeout(() => no(new Error("tiempo agotado")), 45_000)),
        ]);
      } catch (e) {
        console.warn("Informe PDF pendiente:", e?.message);
      }
      const r = await apiAutoinspeccion(token, "finalizar");
      setIns(r.inspeccion);
      setPaso("enviado");
    } catch (e) {
      if (manejarErrorVigencia(e)) return;
      setError(e.codigo === "faltan_fotos" ? `Faltan fotos: ${(e.datos?.faltan ?? []).map(labelAngulo).join(", ")}` : e.message);
    } finally {
      setEnviando(false);
    }
  }

  // ── Estados finales / errores ──────────────────────────────
  if (paso === "cargando")
    return (
      <Pantalla>
        <div className="flex justify-center pt-24 text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      </Pantalla>
    );
  if (paso === "no_encontrada")
    return (
      <Estado icon={XCircle} color="bg-red-50 text-red-500" titulo="Link no válido"
        texto="Este enlace de inspección no existe o fue reemplazado. Pide a tu agente que te envíe uno nuevo." />
    );
  if (paso === "error")
    return (
      <Estado icon={AlertTriangle} color="bg-amber-50 text-amber-500" titulo="No pudimos cargar tu inspección"
        texto="Revisa tu conexión a internet e inténtalo de nuevo.">
        <BtnPrimario onClick={() => { setPaso("cargando"); cargar(); }} className="mt-4">
          <RotateCcw className="w-4 h-4" /> Reintentar
        </BtnPrimario>
      </Estado>
    );
  if (paso === "expirado")
    return (
      <Estado icon={Clock} color="bg-gray-100 text-gray-500" titulo="Esta inspección expiró"
        texto="El tiempo para realizar la autoinspección terminó. Comunícate con tu agente de Cofisem para que extienda la vigencia." />
    );
  if (paso === "cancelado")
    return (
      <Estado icon={XCircle} color="bg-red-50 text-red-500" titulo="Inspección cancelada"
        texto="Tu agente canceló esta solicitud. Si crees que es un error, comunícate con él." />
    );
  if (paso === "enviado")
    return (
      <Estado icon={CheckCircle2} color="bg-emerald-50 text-emerald-600" titulo="¡Inspección enviada!"
        texto={`Gracias, ${ins?.cliente_nombre?.split(" ")[0] ?? ""}. Tu agente ya recibió las fotos de tu vehículo. Folio ${ins?.ticket ?? ""}.`} />
    );

  // ── En computadora: QR para continuar en el celular ─────────
  if (!esCelular() && !continuarAqui) {
    return <PantallaQR onContinuar={() => setContinuarAqui(true)} />;
  }

  if (angulo) {
    return (
      <CamaraGuiada
        key={angulo}
        tipo={ins.tipo_vehiculo}
        angulo={angulo}
        serie={ins.serie}
        onCapturada={subirFoto}
        onCerrar={() => setAngulo(null)}
      />
    );
  }

  const tomadas = new Set(Object.keys(fotos));
  const total = ins.angulos.length;
  const completas = ins.angulos.every((a) => tomadas.has(a));

  if (paso === "bienvenida") return <Bienvenida ins={ins} onSiguiente={() => setPaso("permiso")} />;
  if (paso === "permiso") return <PermisoCamara onSiguiente={() => setPaso("info")} onAtras={() => setPaso("bienvenida")} />;
  if (paso === "info")
    return (
      <InfoGeneral
        ins={ins}
        onAtras={() => setPaso("permiso")}
        onConfirmar={async (datos) => {
          const r = await apiAutoinspeccion(token, "aceptar", datos);
          setIns(r.inspeccion);
          setPaso("mapa");
        }}
        onErrorVigencia={manejarErrorVigencia}
      />
    );

  if (paso === "revision")
    return (
      <Pantalla>
        <button onClick={() => setPaso("mapa")} className="text-sm text-gray-500 flex items-center gap-1 mb-3">
          <ChevronLeft className="w-4 h-4" /> Volver al mapa
        </button>
        <h1 className="text-xl font-bold text-gray-800">Revisa tus fotos</h1>
        <p className="text-sm text-gray-500 mt-1 mb-4">Toca cualquier foto para repetirla. Cuando estés conforme, envía la inspección.</p>
        <div className="grid grid-cols-2 gap-3">
          {ins.angulos.map((a) => (
            <button key={a} onClick={() => setAngulo(a)} className="rounded-xl overflow-hidden bg-white border border-gray-100 text-left">
              {fotos[a]?.url ? (
                <img src={fotos[a].url} alt={labelAngulo(a)} className="w-full aspect-[4/3] object-cover bg-gray-100" />
              ) : (
                <div className="w-full aspect-[4/3] bg-gray-100 flex items-center justify-center text-gray-300">
                  <Camera className="w-6 h-6" />
                </div>
              )}
              <div className="px-2.5 py-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-gray-700 truncate">{labelAngulo(a)}</span>
                <RotateCcw className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              </div>
            </button>
          ))}
        </div>
        {error && <p className="text-sm text-red-600 mt-4">{error}</p>}
        <BtnPrimario onClick={finalizar} disabled={!completas || enviando} className="mt-5">
          {enviando && <Loader2 className="w-4 h-4 animate-spin" />} {enviando ? "Enviando…" : "Enviar inspección"}
        </BtnPrimario>
        {enviando && (
          <p className="text-xs text-gray-500 text-center mt-2">Puede tardar unos segundos. No cierres esta pantalla.</p>
        )}
      </Pantalla>
    );

  // paso === "mapa"
  return (
    <Pantalla>
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-xl font-bold text-gray-800">Fotos del vehículo</h1>
        <span className="text-sm font-bold text-[#13193a] tabular-nums">{tomadas.size} de {total}</span>
      </div>
      <p className="text-sm text-gray-500 mb-2">Toca cada cámara para tomar la foto de ese ángulo. Se marcan en verde al completarse.</p>
      <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden mb-6">
        <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(tomadas.size / total) * 100}%` }} />
      </div>
      <MapaVehiculo tipo={ins.tipo_vehiculo} angulos={ins.angulos} tomadas={tomadas} onElegir={setAngulo} />
      <p className="text-[11px] text-gray-400 text-center mt-6">Vigente hasta {fmtFechaHora(ins.expira_en)}</p>
      <BtnPrimario onClick={() => setPaso("revision")} disabled={!completas} className="mt-4">
        {completas ? "Revisar y enviar" : `Faltan ${total - tomadas.size} fotos`}
      </BtnPrimario>
    </Pantalla>
  );
}

function PantallaQR({ onContinuar }) {
  const [qr, setQr] = useState(null);
  useEffect(() => {
    QRCode.toDataURL(window.location.href, { width: 260, margin: 1, color: { dark: MARCA } }).then(setQr);
  }, []);
  return (
    <Pantalla>
      <div className="bg-white rounded-2xl border border-gray-100 p-6 text-center space-y-4 mt-6">
        <h1 className="text-xl font-bold text-gray-800">Continúa en tu celular</h1>
        <p className="text-sm text-gray-500">La autoinspección se hace con la cámara de tu celular. Escanea este código para abrirla ahí.</p>
        {qr ? <img src={qr} alt="Código QR" className="mx-auto w-56 h-56" /> : <div className="w-56 h-56 mx-auto bg-gray-100 rounded-xl" />}
        <button onClick={onContinuar} className="text-xs text-gray-400 underline">
          Continuar en este dispositivo
        </button>
      </div>
    </Pantalla>
  );
}

function Bienvenida({ ins, onSiguiente }) {
  const [acepta, setAcepta] = useState(false);
  const [verAviso, setVerAviso] = useState(false);
  return (
    <Pantalla>
      <h1 className="text-xl font-bold text-gray-800">Hola, {ins.cliente_nombre?.split(" ")[0]}</h1>
      <p className="text-sm text-gray-500 mt-2 leading-relaxed">
        Vamos a tomar {ins.angulos.length} fotos de tu {ins.tipo_vehiculo === "moto" ? "moto" : "vehículo"} para tu póliza con{" "}
        <b className="text-gray-700">{ins.aseguradora}</b>. Te tomará unos 10 minutos y te iremos guiando en cada foto.
      </p>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 mt-5 space-y-3 text-sm">
        <div className="flex gap-3">
          <Clock className="w-5 h-5 text-[#13193a] shrink-0" />
          <p className="text-gray-600">Tienes hasta el <b>{fmtFechaHora(ins.expira_en)}</b> para terminar. Si sales, al volver a abrir el link continúas donde te quedaste.</p>
        </div>
        <div className="flex gap-3">
          <Camera className="w-5 h-5 text-[#13193a] shrink-0" />
          <p className="text-gray-600">Hazlo de día o con buena luz, con el vehículo limpio y espacio para rodearlo.</p>
        </div>
      </div>
      <label className="flex items-start gap-3 mt-5 text-sm text-gray-600">
        <input type="checkbox" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} className="mt-1 w-4 h-4 accent-[#13193a]" />
        <span>
          Acepto los términos y el{" "}
          <button type="button" onClick={() => setVerAviso((v) => !v)} className="underline text-[#13193a] font-semibold">
            aviso de privacidad
          </button>
          .
        </span>
      </label>
      {verAviso && (
        <div className="mt-3 bg-white rounded-xl border border-gray-100 p-4 text-xs text-gray-500 leading-relaxed space-y-2 max-h-64 overflow-y-auto">
          <p>
            Cofisem utilizará las fotografías de tu vehículo, la fecha y hora de cada toma, tu ubicación aproximada (solo si das permiso)
            y los datos del vehículo con el único fin de realizar la inspección previa a la emisión o renovación de tu póliza y de
            compartirlos con la aseguradora correspondiente.
          </p>
          <p>
            Las fotos deben tomarse en el momento desde la cámara; no se permite subir imágenes de la galería. Proporcionar información
            falsa puede invalidar la cobertura.
          </p>
          <p>Puedes ejercer tus derechos de acceso, rectificación, cancelación u oposición comunicándote con tu agente de Cofisem.</p>
        </div>
      )}
      <BtnPrimario onClick={onSiguiente} disabled={!acepta} className="mt-6">
        Comenzar
      </BtnPrimario>
    </Pantalla>
  );
}

function PermisoCamara({ onSiguiente, onAtras }) {
  const [estado, setEstado] = useState(null); // null | probando | denegado | error
  async function pedir() {
    setEstado("probando");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      s.getTracks().forEach((t) => t.stop());
      // Ubicación opcional para fechar y ubicar cada foto.
      navigator.geolocation?.getCurrentPosition(() => {}, () => {}, { timeout: 8000 });
      onSiguiente();
    } catch (e) {
      setEstado(e?.name === "NotAllowedError" ? "denegado" : "error");
    }
  }
  const sinCamara = !navigator.mediaDevices?.getUserMedia;
  return (
    <Pantalla>
      <button onClick={onAtras} className="text-sm text-gray-500 flex items-center gap-1 mb-3">
        <ChevronLeft className="w-4 h-4" /> Atrás
      </button>
      <div className="flex flex-col items-center text-center gap-3 pt-4">
        <div className="w-16 h-16 rounded-full bg-[#13193a]/5 text-[#13193a] flex items-center justify-center">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-gray-800">Permiso de cámara</h1>
        <p className="text-sm text-gray-500 leading-relaxed">
          Para tomar las fotos necesitamos usar la cámara trasera de tu celular. Tu navegador te pedirá permiso: toca <b>Permitir</b>.
        </p>
        <p className="text-xs text-gray-400 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5" /> También te pediremos tu ubicación (opcional) para registrar dónde se tomaron.
        </p>
        {sinCamara && (
          <p className="text-sm text-red-600">Tu navegador no permite usar la cámara. Abre el link en Chrome o Safari actualizado.</p>
        )}
        {estado === "denegado" && (
          <p className="text-sm text-red-600">
            El permiso fue rechazado. Actívalo en la configuración del navegador (ícono del candado junto a la dirección) y vuelve a intentar.
          </p>
        )}
        {estado === "error" && <p className="text-sm text-red-600">No pudimos abrir la cámara. Cierra otras apps que la estén usando.</p>}
        <BtnPrimario onClick={pedir} disabled={sinCamara || estado === "probando"} className="mt-4">
          {estado === "probando" && <Loader2 className="w-4 h-4 animate-spin" />} Permitir cámara
        </BtnPrimario>
      </div>
    </Pantalla>
  );
}

function InfoGeneral({ ins, onConfirmar, onAtras, onErrorVigencia }) {
  const [email, setEmail] = useState(ins.cliente_email ?? "");
  const [tel, setTel] = useState(ins.cliente_telefono ?? "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const campo = "w-full px-3 py-3 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#13193a]/20";
  async function confirmar() {
    setGuardando(true);
    setError(null);
    try {
      await onConfirmar({ cliente_email: email, cliente_telefono: tel });
    } catch (e) {
      if (!onErrorVigencia(e)) setError("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  }
  return (
    <Pantalla>
      <button onClick={onAtras} className="text-sm text-gray-500 flex items-center gap-1 mb-3">
        <ChevronLeft className="w-4 h-4" /> Atrás
      </button>
      <h1 className="text-xl font-bold text-gray-800">Confirma tus datos</h1>
      <p className="text-sm text-gray-500 mt-1 mb-4">Revisa que la información sea correcta.</p>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3 text-sm mb-4">
        {[
          ["Nombre", ins.cliente_nombre],
          ["Número de serie", ins.serie],
          ["Vehículo", ins.vehiculo_descripcion],
          ["Aseguradora", ins.aseguradora],
          ["Póliza", ins.poliza_numero],
          ["Folio", ins.ticket],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <span className="text-gray-400">{k}</span>
              <span className="font-semibold text-gray-800 text-right break-all">{v}</span>
            </div>
          ))}
      </div>
      <div className="space-y-3">
        <div>
          <label className="text-xs font-bold text-gray-500">Correo</label>
          <input type="email" className={campo} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="text-xs font-bold text-gray-500">Teléfono</label>
          <input inputMode="tel" className={campo} value={tel} onChange={(e) => setTel(e.target.value)} />
        </div>
      </div>
      <p className="text-[11px] text-gray-400 mt-3">Si el número de serie no coincide con tu vehículo, avisa a tu agente antes de continuar.</p>
      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
      <BtnPrimario onClick={confirmar} disabled={guardando} className="mt-5">
        {guardando && <Loader2 className="w-4 h-4 animate-spin" />} Mis datos son correctos
      </BtnPrimario>
    </Pantalla>
  );
}
