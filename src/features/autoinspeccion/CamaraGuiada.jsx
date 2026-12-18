// ============================================================
// Cámara guiada: video de la cámara trasera + silueta del ángulo.
// Solo captura en vivo (no se permite subir desde la galería).
// Valida luz y nitidez antes de aceptar la foto.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { X, RotateCcw, Check, Loader2, Sun, Smartphone, AlertTriangle } from "lucide-react";
import Silueta, { SiluetaMini } from "./siluetas";
import { ANGULOS_INFO } from "./angulos";
import { analizarCalidad, evaluarCalidad, medirBrillo, UMBRALES } from "./deteccion/calidad";
import { cargarSegmentador, segmentarVehiculo } from "./deteccion/segmentador";
import {
  ANGULOS_CON_SILUETA,
  ANGULOS_CON_VEHICULO,
  ANGULOS_POR_COBERTURA,
  crearMapeo,
  evaluarCobertura,
  evaluarTramos,
  evaluarVehiculo,
  puntosDeSilueta,
  zonasDeSilueta,
} from "./deteccion/tramos";
import { TRAMOS_POR_TRAZO } from "./siluetas";
import { leerOdometro, leerVin } from "./deteccion/ocr";

const LADO_MAX = 1600;
const INTENTOS_PARA_FORZAR = 3;
const FRACCION_TRAMOS = 0.6; // la mayor parte del trazo en azul (guía genérica)
const SEG_PARA_DESBLOQUEAR = 20; // si no se logra, se permite tomar igual
const MS_ANALISIS = 140; // ~7 análisis por segundo

export default function CamaraGuiada({ tipo, angulo, serie, onCapturada, onCerrar }) {
  const info = ANGULOS_INFO[angulo] ?? { label: angulo, instruccion: "", orientacion: "horizontal" };
  const horizontal = info.orientacion === "horizontal";

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const contRef = useRef(null);
  const [fase, setFase] = useState("instrucciones"); // instrucciones | camara | revision | subiendo
  const [errorCam, setErrorCam] = useState(null);
  const [vertical, setVertical] = useState(() => window.innerHeight > window.innerWidth);
  const [pocaLuz, setPocaLuz] = useState(false);
  const [captura, setCaptura] = useState(null); // { url, blob, calidad, problema }
  const [rechazos, setRechazos] = useState(0);
  const [det, setDet] = useState(null); // segmentador (null = sin IA)
  const [cargandoIA, setCargandoIA] = useState(ANGULOS_CON_VEHICULO.has(angulo));
  const [tramosOk, setTramosOk] = useState(() => new Set());
  const [fraccion, setFraccion] = useState(0);
  const [desbloqueado, setDesbloqueado] = useState(false);
  const siluetaRef = useRef(null);

  const usaIA = !!det && ANGULOS_CON_VEHICULO.has(angulo);
  const usaTramos = usaIA && ANGULOS_CON_SILUETA.has(angulo);
  // Frente/atrás: la barra llega a 100% al cumplir la cobertura mínima.
  const umbral = ANGULOS_POR_COBERTURA.has(angulo) ? 1 : FRACCION_TRAMOS;
  const alineado = !usaTramos || fraccion >= umbral || desbloqueado;

  // Carga del modelo en segundo plano (no bloquea si falla).
  useEffect(() => {
    if (!ANGULOS_CON_VEHICULO.has(angulo)) return;
    let vivo = true;
    const limite = setTimeout(() => vivo && setCargandoIA(false), 15000);
    cargarSegmentador().then((d) => {
      if (!vivo) return;
      clearTimeout(limite);
      setDet(d);
      setCargandoIA(false);
    });
    return () => {
      vivo = false;
      clearTimeout(limite);
    };
  }, [angulo]);

  const detener = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const iniciar = useCallback(async () => {
    setErrorCam(null);
    try {
      // Pantalla completa + horizontal donde el navegador lo permite
      // (Android). iPhone no deja forzarlo: se muestra "gira tu teléfono".
      try {
        if (contRef.current?.requestFullscreen && !document.fullscreenElement) {
          await contRef.current.requestFullscreen({ navigationUI: "hide" });
        }
        if (horizontal) await screen.orientation?.lock?.("landscape");
      } catch {
        /* no soportado */
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (e) {
      setErrorCam(
        e?.name === "NotAllowedError"
          ? "No diste permiso para usar la cámara. Actívalo en la configuración del navegador y vuelve a intentarlo."
          : "No se pudo abrir la cámara de tu teléfono.",
      );
    }
  }, [horizontal]);

  useEffect(() => {
    const h = () => setVertical(window.innerHeight > window.innerWidth);
    window.addEventListener("resize", h);
    window.addEventListener("orientationchange", h);
    return () => {
      window.removeEventListener("resize", h);
      window.removeEventListener("orientationchange", h);
    };
  }, []);

  useEffect(() => {
    return () => {
      detener();
      try {
        screen.orientation?.unlock?.();
      } catch {
        /* no soportado */
      }
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [detener]);

  // Aviso en vivo de luz.
  useEffect(() => {
    if (fase !== "camara") return;
    const t = setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      const b = medirBrillo(v);
      if (b != null) setPocaLuz(b < UMBRALES.brilloMin);
    }, 600);
    return () => clearInterval(t);
  }, [fase]);

  // Detección en vivo: tramos de la silueta que coinciden con el vehículo.
  useEffect(() => {
    if (fase !== "camara" || !usaTramos) return;
    const porCobertura = ANGULOS_POR_COBERTURA.has(angulo);
    const tramos = porCobertura ? null : puntosDeSilueta(tipo, angulo);
    const zonas = porCobertura ? zonasDeSilueta(tipo, angulo) : null;
    const t = setInterval(() => {
      const v = videoRef.current;
      const svg = siluetaRef.current?.querySelector("svg");
      if (!v || v.readyState < 2 || !svg || !contRef.current) return;
      const seg = segmentarVehiculo(det, v);
      if (!seg) return;
      const mapeo = crearMapeo(svg.getBoundingClientRect(), contRef.current.getBoundingClientRect(), v, seg);
      if (porCobertura) {
        // El trazo se llena de azul como barra de avance según la cobertura.
        const r = evaluarCobertura(seg, zonas, mapeo);
        const n = r.fraccion >= 1 ? TRAMOS_POR_TRAZO : Math.floor(r.fraccion * TRAMOS_POR_TRAZO);
        setTramosOk(new Set(Array.from({ length: n }, (_, i) => i)));
        setFraccion(r.fraccion);
        return;
      }
      const r = evaluarTramos(seg, tramos, mapeo);
      setTramosOk(r.ok);
      setFraccion(r.fraccion);
    }, MS_ANALISIS);
    const d = setTimeout(() => setDesbloqueado(true), SEG_PARA_DESBLOQUEAR * 1000);
    return () => {
      clearInterval(t);
      clearTimeout(d);
    };
  }, [fase, usaTramos, det, tipo, angulo]);

  async function empezar() {
    setFase("camara");
    await iniciar();
  }

  function tomar() {
    const v = videoRef.current;
    if (!v || v.readyState < 2 || !v.videoWidth) return;
    const escala = Math.min(1, LADO_MAX / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * escala);
    c.height = Math.round(v.videoHeight * escala);
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    const calidad = analizarCalidad(c);
    let problema = calidad ? evaluarCalidad(calidad) : null;
    let vehiculo = null;
    if (usaIA) {
      const seg = segmentarVehiculo(det, c);
      if (seg) {
        vehiculo = {
          area: Number(seg.area.toFixed(3)),
          toca: seg.toca,
          bbox: seg.bbox && { ...seg.bbox, w: seg.w, h: seg.h },
          tramos: usaTramos ? Number(fraccion.toFixed(2)) : null,
        };
        problema ??= evaluarVehiculo(seg, angulo, tipo, c.width / c.height);
        if (!problema && ANGULOS_POR_COBERTURA.has(angulo) && fraccion < 0.5) {
          problema = { codigo: "sin_vehiculo", mensaje: "No se ve el vehículo dentro de la guía. Acércate o aléjate hasta que lo llene." };
        }
      }
    }
    c.toBlob(
      (blob) => {
        if (!blob) return;
        const ocr = !problema && (angulo === "vin" || angulo === "odometro");
        setCaptura({ url: URL.createObjectURL(blob), blob, calidad, vehiculo, problema, leyendo: ocr, ancho: c.width, alto: c.height });
        if (problema) setRechazos((n) => n + 1);
        setFase("revision");
        if (ocr) {
          const lectura = angulo === "vin" ? leerVin(c, serie) : leerOdometro(c);
          lectura.then((r) => {
            setCaptura((cap) => {
              if (!cap || cap.blob !== blob) return cap;
              const aviso =
                r && !r.legible
                  ? {
                      codigo: angulo === "vin" ? "vin_ilegible" : "odometro_ilegible",
                      mensaje:
                        angulo === "vin"
                          ? "No se alcanza a leer el número de serie o no coincide con el registrado. Acércate y evita reflejos."
                          : "No se alcanza a leer el kilometraje. Acércate al tablero y evita reflejos.",
                      suave: true,
                    }
                  : null;
              return { ...cap, leyendo: false, ocr: r, problema: aviso };
            });
          });
        }
      },
      "image/jpeg",
      0.86,
    );
  }

  function repetir() {
    if (captura?.url) URL.revokeObjectURL(captura.url);
    setCaptura(null);
    setFase("camara");
  }

  async function usar(forzada = false) {
    if (!captura) return;
    setFase("subiendo");
    try {
      await onCapturada(captura.blob, {
        brillo: captura.calidad?.brillo ?? null,
        nitidez: captura.calidad?.nitidez ?? null,
        problema: captura.problema?.codigo ?? null,
        forzada,
        rechazos,
        ancho: captura.ancho,
        alto: captura.alto,
        umbrales: UMBRALES,
        ia: usaIA ? { modelo: "deeplab_v3", ...captura.vehiculo } : null,
        ocr: captura.ocr ?? null,
      });
      detener();
    } catch (e) {
      setFase("revision");
      setCaptura((c) => ({ ...c, errorSubida: e.message || "No se pudo subir la foto. Revisa tu conexión." }));
    }
  }

  const pedirGiro = horizontal && vertical && fase === "camara";

  return (
    <div ref={contRef} className="fixed inset-0 z-50 bg-black text-white select-none">
      {/* Video siempre montado para no perder el stream entre fases */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover ${fase === "camara" ? "" : "invisible"}`}
      />

      {fase === "instrucciones" && (
        <div className="absolute inset-0 overflow-y-auto bg-[#13193a]">
          <div className="min-h-full flex flex-col items-center justify-center gap-5 p-6 max-w-md mx-auto text-center">
            <p className="text-xs uppercase tracking-widest text-white/50">Foto</p>
            <h2 className="text-2xl font-bold -mt-3">{info.label}</h2>
            <div className="w-full bg-white rounded-2xl p-4">
              <SiluetaMini tipo={tipo} angulo={angulo} className="w-full" />
            </div>
            <p className="text-sm text-white/80 leading-relaxed">{info.instruccion}</p>
            <div className="grid grid-cols-2 gap-3 w-full text-left text-xs">
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 p-3">
                <p className="font-bold text-emerald-300 mb-1">Así sí</p>
                <p className="text-white/70">{info.asiSi ?? "Vehículo dentro de la guía, con buena luz y enfocado."}</p>
              </div>
              <div className="rounded-xl bg-red-500/15 border border-red-400/30 p-3">
                <p className="font-bold text-red-300 mb-1">Así no</p>
                <p className="text-white/70">Partes cortadas, a contraluz, de noche o con la foto movida.</p>
              </div>
            </div>
            {horizontal && (
              <p className="text-xs text-white/60 flex items-center gap-2">
                <Smartphone className="w-4 h-4 rotate-90" /> Usa el teléfono en horizontal
              </p>
            )}
            <div className="flex gap-3 w-full">
              <button onClick={onCerrar} className="flex-1 py-3 rounded-xl border border-white/20 font-semibold">
                Volver
              </button>
              <button onClick={empezar} className="flex-1 py-3 rounded-xl bg-white text-[#13193a] font-bold">
                Abrir cámara
              </button>
            </div>
          </div>
        </div>
      )}

      {fase === "camara" && (
        <>
          {!pedirGiro && (
            <div ref={siluetaRef} className="absolute inset-0 flex items-center justify-center p-[3%] pointer-events-none">
              <Silueta tipo={tipo} angulo={angulo} tramosOk={usaTramos ? tramosOk : undefined} className="w-full h-full" />
            </div>
          )}

          <div className="absolute top-0 inset-x-0 flex items-center justify-between p-3 bg-gradient-to-b from-black/60 to-transparent">
            <button onClick={onCerrar} className="w-10 h-10 rounded-full bg-black/40 flex items-center justify-center">
              <X className="w-5 h-5" />
            </button>
            <p className="text-sm font-bold drop-shadow">{info.label}</p>
            <span className="w-10" />
          </div>

          {!pedirGiro && !errorCam && (cargandoIA || usaTramos) && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-black/60 text-xs font-semibold flex items-center gap-2">
              {cargandoIA ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Preparando la guía…
                </>
              ) : fraccion >= umbral ? (
                <span className="text-blue-300">¡Bien! Ya puedes tomar la foto</span>
              ) : (
                <>
                  Acomoda el vehículo dentro de la guía
                  <span className="tabular-nums text-blue-300">{Math.round(fraccion * 100)}%</span>
                </>
              )}
            </div>
          )}

          {pocaLuz && !pedirGiro && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-amber-500 text-black text-xs font-bold flex items-center gap-2 shadow">
              <Sun className="w-4 h-4" /> No hay suficiente luz
            </div>
          )}

          {errorCam && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center bg-black/80">
              <AlertTriangle className="w-10 h-10 text-amber-400" />
              <p className="text-sm">{errorCam}</p>
              <button onClick={iniciar} className="px-5 py-3 rounded-xl bg-white text-[#13193a] font-bold">
                Reintentar
              </button>
            </div>
          )}

          {pedirGiro && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/85 p-8 text-center">
              <Smartphone className="w-14 h-14 animate-[spin_2.5s_ease-in-out_infinite]" style={{ animationIterationCount: "infinite" }} />
              <p className="text-lg font-bold">Gira tu teléfono</p>
              <p className="text-sm text-white/70">Esta foto se toma en horizontal para que quepa el vehículo completo.</p>
            </div>
          )}

          {!pedirGiro && !errorCam && (
            <button
              onClick={tomar}
              disabled={!alineado}
              aria-label="Tomar foto"
              className={`absolute w-[72px] h-[72px] rounded-full border-4 border-white bg-white/25 active:bg-white/60 flex items-center justify-center transition-opacity disabled:opacity-30 ${
                vertical ? "bottom-8 left-1/2 -translate-x-1/2" : "right-6 top-1/2 -translate-y-1/2"
              }`}
            >
              <span className="w-14 h-14 rounded-full bg-white" />
            </button>
          )}
        </>
      )}

      {(fase === "revision" || fase === "subiendo") && captura && (
        <div className="absolute inset-0 flex flex-col bg-black">
          <div className="flex-1 min-h-0 flex items-center justify-center p-3">
            <img src={captura.url} alt="Foto tomada" className="max-w-full max-h-full object-contain rounded-lg" />
          </div>
          <div className="p-4 space-y-3 bg-[#13193a]">
            {captura.leyendo ? (
              <p className="text-sm text-white/80 text-center flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Leyendo el número…
              </p>
            ) : captura.problema ? (
              <div className="rounded-xl bg-red-500/15 border border-red-400/30 px-4 py-3 text-sm flex gap-2">
                <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                <span>{captura.problema.mensaje}</span>
              </div>
            ) : (
              <p className="text-sm text-white/80 text-center">Revisa que el vehículo se vea completo y claro.</p>
            )}
            {captura.errorSubida && <p className="text-sm text-amber-300 text-center">{captura.errorSubida}</p>}
            <div className="flex gap-3 max-w-md mx-auto">
              <button
                onClick={repetir}
                disabled={fase === "subiendo"}
                className="flex-1 py-3 rounded-xl border border-white/25 font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <RotateCcw className="w-4 h-4" /> Repetir
              </button>
              {(!captura.problema || captura.problema.suave || rechazos >= INTENTOS_PARA_FORZAR) && (
                <button
                  onClick={() => usar(!!captura.problema)}
                  disabled={fase === "subiendo" || captura.leyendo}
                  className="flex-1 py-3 rounded-xl bg-white text-[#13193a] font-bold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {fase === "subiendo" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  {fase === "subiendo" ? "Subiendo…" : captura.problema ? "Usar de todos modos" : "Usar foto"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
