package com.cofisem.ajustadores;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;

/** Datos del celular vinculado. Viven fuera del WebView para que la alarma funcione con la app cerrada. */
final class Almacen {

    static final String URL = "url";
    static final String KEY = "key";
    static final String TOKEN = "token";
    static final String CANAL = "canal";
    static final String USUARIO = "usuario";
    static final String VOLUMEN_PREVIO = "volumen_previo";
    private static final String POR_ENVIAR = "enterados_por_enviar";

    private Almacen() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences("guardia", Context.MODE_PRIVATE);
    }

    static String leer(Context c, String clave) {
        return prefs(c).getString(clave, null);
    }

    static boolean vinculado(Context c) {
        return leer(c, TOKEN) != null;
    }

    static void vincular(Context c, String url, String key, String token, String canal, String usuario) {
        prefs(c)
            .edit()
            .putString(URL, url)
            .putString(KEY, key)
            .putString(TOKEN, token)
            .putString(CANAL, canal)
            .putString(USUARIO, usuario)
            .remove(POR_ENVIAR)
            .apply();
    }

    static void olvidar(Context c) {
        prefs(c).edit().remove(TOKEN).remove(CANAL).remove(USUARIO).remove(POR_ENVIAR).apply();
    }

    /** "Enterado" ya marcados que el servidor aún no confirma (por ejemplo, sin señal). */
    static synchronized Set<String> porEnviar(Context c) {
        return new HashSet<>(prefs(c).getStringSet(POR_ENVIAR, new HashSet<>()));
    }

    static synchronized void agregarPorEnviar(Context c, long alertaId) {
        Set<String> s = porEnviar(c);
        s.add(String.valueOf(alertaId));
        prefs(c).edit().putStringSet(POR_ENVIAR, s).apply();
    }

    static synchronized void quitarPorEnviar(Context c, String alertaId) {
        Set<String> s = porEnviar(c);
        s.remove(alertaId);
        prefs(c).edit().putStringSet(POR_ENVIAR, s).apply();
    }
}
