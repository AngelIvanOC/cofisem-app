// ============================================================
// src/shared/useAtras.js
// Botón "atrás" del celular (solo lo usa la app Android, ver movil/).
// Cada pantalla o ventana abierta registra qué hacer; atrás ejecuta la
// última que se abrió. En la web nadie llama a ejecutarAtras().
// ============================================================
import { useEffect, useRef } from "react";

const pila = [];

export function useAtras(accion, activo = true) {
  const ref = useRef(accion);
  useEffect(() => { ref.current = accion; });
  useEffect(() => {
    if (!activo) return;
    const entrada = () => ref.current?.();
    pila.push(entrada);
    return () => { pila.splice(pila.indexOf(entrada), 1); };
  }, [activo]);
}

// true si había algo que cerrar.
export function ejecutarAtras() {
  const ultima = pila[pila.length - 1];
  if (!ultima) return false;
  ultima();
  return true;
}
