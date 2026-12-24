// Búsqueda en vivo por número de póliza, con pausa al escribir.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buscarPolizaPorNumero,
  inspeccionesDePoliza,
  MIN_NUMERO_POLIZA,
  normPoliza,
  permiteInspeccion,
} from "../../services/inspecciones";

const PAUSA = 400;
const VACIO = [];

/**
 * Pólizas e inspecciones que corresponden a un número.
 * estado: "vacio" | "corto" | "buscando" | "lista" | "error"
 * @param {object} p
 * @param {string} p.numero
 * @param {string} [p.aseguradora] limita las inspecciones a esa aseguradora
 * @param {string} [p.serie]       también reconoce inspecciones por la serie
 * @param {boolean} [p.activo]
 */
export function usePoliza({ numero, aseguradora = "", serie = "", activo = true }) {
  const num = normPoliza(numero);
  const ser = normPoliza(serie);
  const numOk = num.length >= MIN_NUMERO_POLIZA;
  const serOk = ser.length >= 8;
  const clave = activo && (numOk || serOk) ? `${numOk ? num : ""}|${aseguradora}|${serOk ? ser : ""}` : "";
  const [version, setVersion] = useState(0);
  const refrescar = useCallback(() => setVersion((v) => v + 1), []);
  const [r, setR] = useState({ clave: "", polizas: VACIO, inspecciones: VACIO, error: null });

  useEffect(() => {
    if (!clave) return;
    let vivo = true;
    const [n, a, s] = clave.split("|");
    const t = setTimeout(async () => {
      try {
        const [polizas, inspecciones] = await Promise.all([
          n ? buscarPolizaPorNumero(n) : VACIO,
          inspeccionesDePoliza({ numero: n, aseguradora: a, serie: s }),
        ]);
        if (vivo) setR({ clave, polizas, inspecciones, error: null });
      } catch (e) {
        if (vivo) setR({ clave, polizas: VACIO, inspecciones: VACIO, error: e.message });
      }
    }, PAUSA);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [clave, version]);

  return useMemo(() => {
    const alDia = !!clave && r.clave === clave;
    return {
      estado: !num
        ? "vacio"
        : !numOk
          ? "corto"
          : !alDia
            ? "buscando"
            : r.error
              ? "error"
              : "lista",
      polizas: alDia ? r.polizas : VACIO,
      inspecciones: alDia ? r.inspecciones : VACIO,
      refrescar,
    };
  }, [clave, r, num, numOk, refrescar]);
}

/**
 * Inspecciones que se enlazan a la póliza que se está capturando: por número,
 * o por serie si se generaron sin número. Mismo criterio que la BD
 * (supabase/inspecciones_poliza.sql), que es la que enlaza al guardar.
 * Número y serie se consultan aparte: llenar la serie con los datos de la
 * inspección no debe reiniciar la búsqueda por número.
 */
export function useInspeccionesPoliza({ numero, aseguradora, serie, activo = true }) {
  const aplica = activo && (!aseguradora || permiteInspeccion(aseguradora));
  const busqueda = usePoliza({ numero, activo });
  const porSerie = usePoliza({ numero: "", serie, activo: aplica });
  const { refrescar } = busqueda;
  const { refrescar: refrescarSerie } = porSerie;

  const r = useMemo(() => {
    const deAseg = (i) => aplica && (!aseguradora || i.aseguradora === aseguradora);
    const enlazadas = busqueda.inspecciones.filter(deAseg);
    const ids = new Set(enlazadas.map((i) => i.id));
    const otras = porSerie.inspecciones.filter((i) => deAseg(i) && !ids.has(i.id));
    enlazadas.push(...otras.filter((i) => aseguradora && i.coincide === "serie"));
    return {
      enlazadas,
      otroNumero: otras.filter((i) => i.coincide === "otro_numero"),
      informes: enlazadas.map((i) => i.informe_path).filter(Boolean),
    };
  }, [aplica, aseguradora, busqueda.inspecciones, porSerie.inspecciones]);

  // Terminada pero sin PDF (el celular del cliente no pudo): se genera aquí.
  const intentados = useRef(new Set());
  useEffect(() => {
    const faltan = r.enlazadas.filter(
      (i) => i.estatus === "inspeccionado" && !i.informe_path && !intentados.current.has(i.id),
    );
    if (!faltan.length) return;
    faltan.forEach((i) => intentados.current.add(i.id));
    (async () => {
      const { asegurarInforme } = await import("../../services/inspeccionPDF");
      const res = await Promise.allSettled(faltan.map((i) => asegurarInforme(i.id)));
      if (res.some((x) => x.value?.informe_path)) {
        refrescar();
        refrescarSerie();
      }
    })();
  }, [r.enlazadas, refrescar, refrescarSerie]);

  return { busqueda, ...r };
}
