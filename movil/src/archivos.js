// El WebView de Android no descarga enlaces blob: como el navegador. Aquí se
// atrapan los clics en <a download> (PDFDownloadLink y descargarBlob) y el
// archivo se guarda en Descargas/Cofisem.
import Swal from "sweetalert2";
import { Guardia } from "./guardia";

const aBase64 = (blob) =>
  new Promise((ok, falla) => {
    const lector = new FileReader();
    lector.onload = () => ok(lector.result.split(",")[1]);
    lector.onerror = () => falla(lector.error);
    lector.readAsDataURL(blob);
  });

async function guardar(url, nombre) {
  try {
    const blob = await (await fetch(url)).blob();
    const archivo = await Guardia.guardarArchivo({
      nombre,
      mime: blob.type || "application/pdf",
      datos: await aBase64(blob),
    });
    const { isConfirmed } = await Swal.fire({
      toast: true,
      position: "bottom",
      text: "Guardado en Descargas",
      showConfirmButton: true,
      confirmButtonText: "Abrir",
      confirmButtonColor: "#13193a",
      timer: 6000,
    });
    if (isConfirmed) await Guardia.abrirArchivo(archivo);
  } catch (e) {
    Swal.fire({ icon: "error", title: "No se pudo abrir el archivo", text: e.message, confirmButtonColor: "#13193a" });
  }
}

export function atraparDescargas() {
  document.addEventListener(
    "click",
    (e) => {
      const enlace = e.target.closest?.("a[download]");
      if (!enlace?.href.startsWith("blob:")) return;
      e.preventDefault();
      guardar(enlace.href, enlace.download || "documento.pdf");
    },
    true,
  );
}
