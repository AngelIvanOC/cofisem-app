import { useState } from "react";
import Swal from "sweetalert2";
import { Copy, Check, Mail, MessageCircle, Clock, Ban, Trash2, Loader2 } from "lucide-react";
import {
  cancelarInspeccion,
  eliminarInspeccion,
  extenderInspeccion,
  linkInspeccion,
  mensajeWhatsApp,
  reenviarInspeccion,
  VIGENCIAS,
} from "../../services/inspecciones";
import { linkWhatsApp } from "../../services/renovaciones";
import { esVigente } from "./utils";

const COLOR = "#1447e6";

export default function AccionesInspeccion({ inspeccion: i, onCambio, variante = "iconos" }) {
  const [copiado, setCopiado] = useState(false);
  const [ocupado, setOcupado] = useState(null);

  const vigente = esVigente(i);
  const extendible = ["pendiente", "en_proceso", "expirado"].includes(i.estatus);
  const cancelable = ["pendiente", "en_proceso", "expirado"].includes(i.estatus);
  const wa = vigente ? linkWhatsApp(i.cliente_telefono, mensajeWhatsApp(i)) : null;

  async function correr(clave, fn) {
    setOcupado(clave);
    try {
      await fn();
    } catch (e) {
      Swal.fire({ icon: "error", title: "No se pudo completar", text: e.message, confirmButtonColor: COLOR });
    } finally {
      setOcupado(null);
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(linkInspeccion(i.token));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      Swal.fire({ title: "Link de la inspección", input: "text", inputValue: linkInspeccion(i.token), confirmButtonColor: COLOR });
    }
  }

  async function reenviar() {
    const { value: email, isConfirmed } = await Swal.fire({
      title: "Reenviar correo",
      input: "email",
      inputLabel: "Correo del cliente",
      inputValue: i.cliente_email ?? "",
      showCancelButton: true,
      confirmButtonText: "Enviar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: COLOR,
      validationMessage: "Correo inválido",
    });
    if (!isConfirmed || !email) return;
    await correr("correo", async () => {
      const r = await reenviarInspeccion(i.id, email !== i.cliente_email ? email : undefined);
      if (r.correo?.enviado) {
        Swal.fire({ icon: "success", title: "Correo enviado", timer: 1600, showConfirmButton: false });
      } else {
        Swal.fire({
          icon: "warning",
          title: "No se envió el correo",
          text:
            r.correo?.motivo === "sin_proveedor"
              ? "El envío de correo aún no está configurado. Comparte el link por WhatsApp o cópialo."
              : "El proveedor de correo rechazó el envío. Comparte el link por WhatsApp o cópialo.",
          confirmButtonColor: COLOR,
        });
      }
      onCambio?.();
    });
  }

  async function extender() {
    const { value: horas, isConfirmed } = await Swal.fire({
      title: "Extender vigencia",
      text: i.estatus === "expirado" ? "El link volverá a funcionar." : "Se suma al tiempo que le queda.",
      input: "select",
      inputOptions: Object.fromEntries(VIGENCIAS.map((v) => [v.horas, v.label])),
      inputValue: 48,
      showCancelButton: true,
      confirmButtonText: "Extender",
      cancelButtonText: "Cancelar",
      confirmButtonColor: COLOR,
    });
    if (!isConfirmed) return;
    await correr("extender", async () => {
      await extenderInspeccion(i.id, Number(horas));
      onCambio?.();
    });
  }

  async function cancelar() {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: `¿Cancelar ${i.ticket}?`,
      text: "El link dejará de funcionar de inmediato. Esta acción no se puede deshacer.",
      showCancelButton: true,
      confirmButtonText: "Sí, cancelar",
      cancelButtonText: "No",
      confirmButtonColor: "#dc2626",
    });
    if (!isConfirmed) return;
    await correr("cancelar", async () => {
      await cancelarInspeccion(i.id);
      onCambio?.();
    });
  }

  async function eliminar() {
    const fotos = Number(i.fotos_tomadas ?? 0);
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: `¿Eliminar ${i.ticket}?`,
      html:
        `Se borrarán los datos de la inspección y <b>toda su carpeta de fotos</b>` +
        (fotos ? ` (${fotos} foto${fotos === 1 ? "" : "s"})` : "") +
        `.` +
        (i.informe_path && i.poliza_cofisem_id
          ? `<br/>El informe PDF se conserva en el respaldo de la póliza.`
          : ``) +
        `<br/>El link dejará de funcionar. Esta acción no se puede deshacer.`,
      input: "text",
      inputPlaceholder: `Escribe ${i.ticket} para confirmar`,
      inputValidator: (v) => (v?.trim().toUpperCase() === String(i.ticket).toUpperCase() ? null : `Escribe ${i.ticket} para confirmar`),
      showCancelButton: true,
      confirmButtonText: "Sí, eliminar",
      cancelButtonText: "No",
      confirmButtonColor: "#dc2626",
    });
    if (!isConfirmed) return;
    await correr("eliminar", async () => {
      await eliminarInspeccion(i.id);
      Swal.fire({ icon: "success", title: `${i.ticket} eliminada`, timer: 1600, showConfirmButton: false });
      onCambio?.();
    });
  }

  const acciones = [
    vigente && { k: "copiar", label: copiado ? "Copiado" : "Copiar link", icon: copiado ? Check : Copy, onClick: copiar },
    vigente && { k: "correo", label: "Reenviar correo", icon: Mail, onClick: reenviar },
    wa && { k: "wa", label: "WhatsApp", icon: MessageCircle, href: wa },
    extendible && { k: "extender", label: "Extender vigencia", icon: Clock, onClick: extender },
    cancelable && { k: "cancelar", label: "Cancelar", icon: Ban, onClick: cancelar, peligro: true },
    { k: "eliminar", label: "Eliminar", icon: Trash2, onClick: eliminar, peligro: true },
  ].filter(Boolean);

  if (variante === "barra") {
    return (
      <div className="flex flex-wrap gap-2">
        {acciones.map((a) => {
          const Icon = ocupado === a.k ? Loader2 : a.icon;
          const cls = `px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
            a.peligro
              ? "border-red-200 text-red-600 hover:bg-red-50"
              : "border-[#1447e6]/20 text-[#1447e6] hover:bg-[#1447e6]/5"
          }`;
          return a.href ? (
            <a key={a.k} href={a.href} target="_blank" rel="noreferrer" className={cls}>
              <Icon className="w-3.5 h-3.5" /> {a.label}
            </a>
          ) : (
            <button key={a.k} onClick={a.onClick} disabled={!!ocupado} className={cls}>
              <Icon className={`w-3.5 h-3.5 ${ocupado === a.k ? "animate-spin" : ""}`} /> {a.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {acciones.map((a) => {
        const Icon = ocupado === a.k ? Loader2 : a.icon;
        const cls = `w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
          a.peligro ? "text-red-500 hover:bg-red-50" : "text-gray-500 hover:bg-gray-100 hover:text-[#1447e6]"
        }`;
        return a.href ? (
          <a key={a.k} href={a.href} target="_blank" rel="noreferrer" title={a.label} className={cls} onClick={(e) => e.stopPropagation()}>
            <Icon className="w-4 h-4" />
          </a>
        ) : (
          <button
            key={a.k}
            title={a.label}
            disabled={!!ocupado}
            onClick={(e) => {
              e.stopPropagation();
              a.onClick();
            }}
            className={cls}
          >
            <Icon className={`w-4 h-4 ${ocupado === a.k ? "animate-spin" : ""}`} />
          </button>
        );
      })}
    </div>
  );
}
