import { Document, Page, View, Text, Image } from "@react-pdf/renderer";
import COFISEM_LOGO from "../../assets/cofisem_logo_completo.png";
import { COLORS } from "./styles";

// Ancho útil A4 horizontal con padding 20: ~802pt
const COLS = [
  { key: "poliza", label: "Póliza", w: 92, align: "left" },
  { key: "asegurado", label: "Asegurado", w: 190, align: "left" },
  { key: "oficina", label: "Oficina", w: 120, align: "left" },
  { key: "formaPago", label: "Forma de pago", w: 70, align: "left" },
  { key: "cuotas", label: "Cuotas", w: 40, align: "center" },
  { key: "cobrado", label: "Cobrado", w: 68, align: "right", money: true },
  { key: "adeudo", label: "En adeudo", w: 68, align: "right", money: true },
  { key: "porCobrar", label: "Por cobrar", w: 68, align: "right", money: true },
  { key: "estatus", label: "Estatus", w: 66, align: "center" },
];

const fmt$ = (n) =>
  `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const th = { fontFamily: "Helvetica-Bold", fontSize: 7, color: COLORS.white };
const td = { fontFamily: "Helvetica", fontSize: 7, color: COLORS.ink };
const tdBold = { fontFamily: "Helvetica-Bold", fontSize: 7, color: COLORS.navy };

const COLOR_ESTATUS = {
  "Por aplicar": "#b45309",
  "Por recibir": COLORS.dim,
  "Al corriente": "#0f7a4a",
  Cancelada: "#b91c1c",
  Vencida: "#b91c1c",
  Anulada: "#b91c1c",
};

function Fila({ children, style, wrap }) {
  return <View style={[{ flexDirection: "row" }, style]} wrap={wrap}>{children}</View>;
}

function Celda({ col, children, textStyle }) {
  return (
    <View style={{ width: col.w, paddingHorizontal: 3, paddingVertical: 3, justifyContent: "center" }}>
      <Text style={[textStyle, { textAlign: col.align }]}>{children}</Text>
    </View>
  );
}

function EncabezadoTabla() {
  return (
    <Fila style={{ backgroundColor: COLORS.navy }}>
      {COLS.map((c) => (
        <Celda key={c.key} col={c} textStyle={th}>{c.label}</Celda>
      ))}
    </Fila>
  );
}

function Resumen({ label, value }) {
  return (
    <Text style={{ fontSize: 7.5, color: COLORS.dim }}>
      {label}: <Text style={{ fontFamily: "Helvetica-Bold", color: COLORS.ink }}>{value}</Text>
    </Text>
  );
}

export default function PagosPDF({ datos }) {
  const d = datos ?? {};
  const registros = d.registros ?? [];
  const tot = registros.reduce(
    (s, r) => ({
      cobrado: s.cobrado + r.cobrado,
      adeudo: s.adeudo + r.adeudo,
      porCobrar: s.porCobrar + r.porCobrar,
    }),
    { cobrado: 0, adeudo: 0, porCobrar: 0 },
  );

  return (
    <Document>
      <Page
        size="A4"
        orientation="landscape"
        style={{ paddingHorizontal: 20, paddingTop: 36, paddingBottom: 28, fontFamily: "Helvetica", backgroundColor: COLORS.white }}
      >
        <Fila style={{ alignItems: "center", marginBottom: 8 }}>
          <View style={{ width: 150 }}>
            <Image src={COFISEM_LOGO} style={{ width: 140 }} />
          </View>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 14, color: COLORS.navy }}>REPORTE DE PAGOS</Text>
            <Text style={{ fontFamily: "Helvetica", fontSize: 8, color: COLORS.dim, marginTop: 2 }}>
              {d.filtrosLabel || "Todas las pólizas"}
            </Text>
          </View>
          <View style={{ width: 150 }} />
        </Fila>

        <Fila
          style={{
            borderTopWidth: 1, borderTopColor: COLORS.rule,
            borderBottomWidth: 1, borderBottomColor: COLORS.rule,
            paddingVertical: 5, marginBottom: 10, justifyContent: "space-between",
          }}
        >
          <Resumen label="Pólizas" value={registros.length} />
          <Resumen label="Cobrado" value={fmt$(tot.cobrado)} />
          <Resumen label="En adeudo" value={fmt$(tot.adeudo)} />
          <Resumen label="Por cobrar" value={fmt$(tot.porCobrar)} />
          <Resumen label="Impreso" value={new Date().toLocaleString("es-MX")} />
        </Fila>

        {/* Encabezado de tabla en la página 1 (en el flujo) */}
        <EncabezadoTabla />
        {/* ...y repetido arriba del margen en las páginas siguientes */}
        <View
          fixed
          style={{ position: "absolute", top: 18, left: 20, right: 20 }}
          render={({ pageNumber }) => (pageNumber > 1 ? <EncabezadoTabla /> : null)}
        />
        <View style={{ borderWidth: 0.5, borderTopWidth: 0, borderColor: COLORS.rule }}>
          {registros.length === 0 ? (
            <View style={{ paddingVertical: 16, alignItems: "center" }}>
              <Text style={{ fontSize: 8, color: COLORS.dim }}>Sin pólizas con los filtros seleccionados.</Text>
            </View>
          ) : (
            registros.map((r, i) => (
              <Fila
                key={i}
                wrap={false}
                style={{
                  backgroundColor: i % 2 === 1 ? COLORS.stripe : COLORS.white,
                  borderBottomWidth: 0.5,
                  borderBottomColor: COLORS.rule,
                }}
              >
                {COLS.map((c) => {
                  let style = td;
                  if (c.key === "poliza") style = tdBold;
                  if (c.key === "estatus") {
                    style = { ...tdBold, color: COLOR_ESTATUS[r.estatus] ?? COLORS.ink };
                  }
                  return (
                    <Celda key={c.key} col={c} textStyle={style}>
                      {c.money ? fmt$(r[c.key]) : (r[c.key] || "—")}
                    </Celda>
                  );
                })}
              </Fila>
            ))
          )}
          {registros.length > 0 && (
            <Fila wrap={false} style={{ backgroundColor: COLORS.subtot }}>
              {COLS.map((c) => (
                <Celda key={c.key} col={c} textStyle={tdBold}>
                  {c.key === "poliza" ? "TOTAL" : c.money ? fmt$(tot[c.key]) : ""}
                </Celda>
              ))}
            </Fila>
          )}
        </View>

        <Text
          style={{ position: "absolute", bottom: 12, left: 20, right: 20, fontSize: 6.5, color: COLORS.dim, textAlign: "center" }}
          fixed
          render={({ pageNumber, totalPages }) => `COFISEM — Reporte de pagos · Página ${pageNumber} de ${totalPages}`}
        />
      </Page>
    </Document>
  );
}
