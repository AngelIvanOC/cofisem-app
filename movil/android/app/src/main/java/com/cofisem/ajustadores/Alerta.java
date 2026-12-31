package com.cofisem.ajustadores;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Un siniestro asignado que el ajustador todavía no marca como enterado. */
final class Alerta {

    /** Id de la alerta del botón "Probar alarma": no existe en el servidor. */
    static final long PRUEBA = -1;

    final long id;
    final long siniestroId;
    final String folio;
    final String tipo;
    final String ubicacion;

    Alerta(long id, long siniestroId, String folio, String tipo, String ubicacion) {
        this.id = id;
        this.siniestroId = siniestroId;
        this.folio = folio;
        this.tipo = tipo;
        this.ubicacion = ubicacion;
    }

    static Alerta prueba() {
        return new Alerta(PRUEBA, 0, "de prueba", "Así sonará cuando te asignen un siniestro", null);
    }

    static List<Alerta> lista(JSONArray filas) {
        List<Alerta> r = new ArrayList<>();
        for (int i = 0; i < filas.length(); i++) {
            JSONObject f = filas.optJSONObject(i);
            if (f == null) continue;
            r.add(new Alerta(f.optLong("id"), f.optLong("siniestro_id"), texto(f, "folio"), texto(f, "tipo"), texto(f, "ubicacion")));
        }
        return r;
    }

    private static String texto(JSONObject f, String clave) {
        return f.isNull(clave) ? null : f.optString(clave);
    }
}
