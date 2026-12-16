// Informe de autoinspección vehicular: datos + fotos por ángulo.
import { Document, Page, View, Text, Image, StyleSheet } from "@react-pdf/renderer";

const MARCA = "#13193a";

const s = StyleSheet.create({
  page: { padding: 28, fontSize: 9, fontFamily: "Helvetica", color: "#111827" },
  header: { backgroundColor: MARCA, color: "#fff", padding: 14, borderRadius: 6, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  marca: { fontSize: 16, fontFamily: "Helvetica-Bold", letterSpacing: 1 },
  sub: { fontSize: 8, opacity: 0.75, marginTop: 2 },
  ticket: { fontSize: 12, fontFamily: "Helvetica-Bold", textAlign: "right" },
  bloque: { marginTop: 12, borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 6, padding: 10 },
  titulo: { fontSize: 9, fontFamily: "Helvetica-Bold", color: MARCA, marginBottom: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  dato: { width: "33.3%", marginBottom: 6, paddingRight: 6 },
  label: { fontSize: 7, color: "#6b7280", textTransform: "uppercase" },
  valor: { fontSize: 9, marginTop: 1 },
  fotos: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginTop: 12 },
  foto: { width: "48.5%", marginBottom: 10, borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 6, overflow: "hidden" },
  img: { width: "100%", height: 170, objectFit: "cover", backgroundColor: "#f3f4f6" },
  pie: { padding: 6 },
  pieTit: { fontSize: 8, fontFamily: "Helvetica-Bold" },
  pieSub: { fontSize: 7, color: "#6b7280", marginTop: 1 },
  vacio: { height: 170, backgroundColor: "#f3f4f6", alignItems: "center", justifyContent: "center", color: "#9ca3af" },
  footer: { position: "absolute", bottom: 16, left: 28, right: 28, fontSize: 7, color: "#9ca3af", flexDirection: "row", justifyContent: "space-between" },
});

function Dato({ label, valor }) {
  return (
    <View style={s.dato}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.valor}>{valor || "—"}</Text>
    </View>
  );
}

/**
 * @param {object} data { inspeccion, agente, oficina, generado, datos: [[label, valor]], fotos: [{ titulo, src, sub }] }
 */
export default function InspeccionPDF({ data }) {
  const { inspeccion: i, datos, asegurado, agente, fotos, generado } = data;
  return (
    <Document title={`Inspección ${i.ticket}`} author="Cofisem">
      <Page size="LETTER" style={s.page}>
        <View style={s.header}>
          <View>
            <Text style={s.marca}>COFISEM</Text>
            <Text style={s.sub}>Informe de autoinspección vehicular</Text>
          </View>
          <View>
            <Text style={s.ticket}>{i.ticket}</Text>
            <Text style={s.sub}>{data.estatus}</Text>
          </View>
        </View>

        <View style={s.bloque}>
          <Text style={s.titulo}>Datos de la inspección</Text>
          <View style={s.grid}>
            {datos.map(([l, v]) => (
              <Dato key={l} label={l} valor={v} />
            ))}
          </View>
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={[s.bloque, { flex: 1 }]}>
            <Text style={s.titulo}>Asegurado</Text>
            {asegurado.map(([l, v]) => (
              <View key={l} style={{ marginBottom: 5 }}>
                <Text style={s.label}>{l}</Text>
                <Text style={s.valor}>{v || "—"}</Text>
              </View>
            ))}
          </View>
          <View style={[s.bloque, { flex: 1 }]}>
            <Text style={s.titulo}>Agente</Text>
            {agente.map(([l, v]) => (
              <View key={l} style={{ marginBottom: 5 }}>
                <Text style={s.label}>{l}</Text>
                <Text style={s.valor}>{v || "—"}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.fotos}>
          {fotos.map((f) => (
            <View key={f.titulo} style={s.foto} wrap={false}>
              {f.src ? <Image src={f.src} style={s.img} /> : <View style={s.vacio}><Text>Sin foto</Text></View>}
              <View style={s.pie}>
                <Text style={s.pieTit}>{f.titulo}</Text>
                {f.sub ? <Text style={s.pieSub}>{f.sub}</Text> : null}
              </View>
            </View>
          ))}
        </View>

        <View style={s.footer} fixed>
          <Text>Generado {generado}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
