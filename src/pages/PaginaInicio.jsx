import { useNavigate } from "react-router-dom";
import logoQualitas from "../assets/logo_qualitas.png";
import logoAna      from "../assets/logo_ana.png";
import logoGaman    from "../assets/GamanLogo.png";
import logoHDI      from "../assets/logo_hdi.png";
import logoBanorte  from "../assets/logo_banorte.png";
import logoAfirme   from "../assets/logo_afirme.png";
import logoAtlas    from "../assets/logo_atlas.png";
import logoAxa      from "../assets/logo_axa.png";
import logoSura     from "../assets/logo_sura.png";

const aseguradoras = [
  {
    id: "qualitas",
    logo: logoQualitas,
    nombre: "Quálitas",
    href: "https://www.qualitas.com.mx/web/guest/home",
    externo: true,
  },
  {
    id: "ana",
    logo: logoAna,
    nombre: "ANA Seguros",
    href: "https://anaseguros.com.mx/anaweb/index.html",
    externo: true,
  },
  {
    id: "hdi",
    logo: logoHDI,
    nombre: "HDI Seguros",
    href: "https://smartoffice.hdi.com.mx/",
    externo: true,
  },
  {
    id: "banorte",
    logo: logoBanorte,
    nombre: "Banorte Seguros",
    href: "https://espaciobanorte.com/portal/ngPortal/#/login",
    externo: true,
  },
  {
    id: "afirme",
    logo: logoAfirme,
    nombre: "Afirme Seguros",
    href: "", // TODO: falta la URL real del portal de Afirme
    externo: true,
  },
  {
    id: "atlas",
    logo: logoAtlas,
    nombre: "Atlas Seguros",
    href: "", // TODO: falta la URL real del portal de Atlas
    externo: true,
  },
  {
    id: "axa",
    logo: logoAxa,
    nombre: "AXA Seguros",
    href: "", // TODO: falta la URL real del portal de AXA
    externo: true,
  },
  {
    id: "sura",
    logo: logoSura,
    nombre: "Sura Seguros",
    href: "", // TODO: falta la URL real del portal de Sura
    externo: true,
  },
  {
    id: "gaman",
    logo: logoGaman,
    nombre: "GAMAN",
    href: "/gaman/",
    externo: false,
  },
];

// `compacta`: celular y tablet (cuadrícula de 3 × 3 que llena el ancho).
function TarjetaAseguradora({ a, onClick, compacta = false }) {
  return (
    <button
      onClick={onClick}
      className={
        compacta
          ? "group bg-white/5 active:bg-white/10 border border-white/10 rounded-xl sm:rounded-2xl p-2.5 sm:p-4 flex flex-col items-center justify-between gap-2 sm:gap-3 min-w-0 aspect-[5/4] sm:aspect-auto"
          : "group bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/25 rounded-2xl p-5 flex flex-col items-center gap-5 transition-all duration-200 hover:shadow-2xl hover:shadow-black/40 hover:-translate-y-1 w-48 2xl:w-52"
      }
    >
      <div
        className={
          compacta
            ? "w-full flex-1 sm:flex-none sm:h-20 min-h-0 flex items-center justify-center"
            : "w-28 h-20 flex items-center justify-center"
        }
      >
        <img
          src={a.logo}
          alt={a.nombre}
          className="max-w-full max-h-full object-contain filter brightness-90 group-hover:brightness-110 transition-all"
        />
      </div>
      <span
        className={`${compacta ? "text-[10px] sm:text-xs w-full truncate text-center" : "text-xs"} font-semibold text-white/50 group-hover:text-white/80 transition-colors uppercase tracking-wide`}
      >
        {a.nombre}
      </span>
    </button>
  );
}

export default function PaginaInicio() {
  const navigate = useNavigate();

  const handleClickDe = (a) => () => {
    if (a.externo) {
      window.open(a.href, "_blank", "noopener,noreferrer");
    } else {
      navigate(a.href);
    }
  };

  const filaArriba = aseguradoras.slice(0, 5);
  const filaAbajo  = aseguradoras.slice(5);

  return (
    <div className="min-h-full bg-[#0a2472] flex flex-col items-center justify-start sm:justify-center px-3 sm:px-6 py-6 sm:py-12">

      {/* Encabezado */}
      <div className="text-center mb-5 sm:mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-400/70 mb-2 sm:mb-3">
          Sistema de gestión
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">
          Selecciona una aseguradora
        </h1>
        <p className="text-sm text-white/40 mt-2">
          Elige con cuál deseas trabajar hoy
        </p>
      </div>

      {/* Celular y tablet: cuadrícula 3 × 3 */}
      <div className="lg:hidden grid grid-cols-3 gap-2 sm:gap-4 w-full max-w-2xl">
        {aseguradoras.map((a) => (
          <TarjetaAseguradora key={a.id} a={a} onClick={handleClickDe(a)} compacta />
        ))}
      </div>

      {/* Escritorio: 5 arriba, 4 abajo */}
      <div className="hidden lg:flex flex-col items-center gap-4 2xl:gap-6 w-full max-w-6xl">
        <div className="flex flex-wrap justify-center gap-4 2xl:gap-6">
          {filaArriba.map((a) => (
            <TarjetaAseguradora key={a.id} a={a} onClick={handleClickDe(a)} />
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-4 2xl:gap-6">
          {filaAbajo.map((a) => (
            <TarjetaAseguradora key={a.id} a={a} onClick={handleClickDe(a)} />
          ))}
        </div>
      </div>

      <p className="text-[11px] text-white/15 mt-6 sm:mt-12 text-center">
        COFISEM · Sistema interno de gestión de pólizas
      </p>
    </div>
  );
}
