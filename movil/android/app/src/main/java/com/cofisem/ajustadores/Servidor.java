package com.cofisem.ajustadores;

import android.content.Context;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import org.json.JSONObject;

/** Llamadas a Supabase con el token del celular (no con la sesión del ajustador). */
final class Servidor {

    private static final MediaType JSON = MediaType.get("application/json");
    private static final OkHttpClient HTTP = new OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .callTimeout(20, TimeUnit.SECONDS)
        .build();
    // El WebSocket queda abierto: sin límite total ni de lectura (lo vigila el latido).
    private static final OkHttpClient SOCKET = HTTP.newBuilder().callTimeout(0, TimeUnit.SECONDS).readTimeout(0, TimeUnit.SECONDS).build();

    private Servidor() {}

    /** Bloquea: llamar fuera del hilo principal. */
    static String rpc(String url, String key, String funcion, JSONObject datos) throws IOException {
        Request r = new Request.Builder()
            .url(url + "/rest/v1/rpc/" + funcion)
            .header("apikey", key)
            .header("Authorization", "Bearer " + key)
            .post(RequestBody.create(datos.toString(), JSON))
            .build();
        try (Response res = HTTP.newCall(r).execute()) {
            String cuerpo = res.body() == null ? "" : res.body().string();
            if (!res.isSuccessful()) throw new IOException(funcion + " HTTP " + res.code());
            return cuerpo;
        }
    }

    static String rpc(Context c, String funcion, JSONObject datos) throws IOException {
        return rpc(Almacen.leer(c, Almacen.URL), Almacen.leer(c, Almacen.KEY), funcion, datos);
    }

    static WebSocket socket(Context c, WebSocketListener oyente) {
        String url = Almacen.leer(c, Almacen.URL) + "/realtime/v1/websocket?vsn=1.0.0&apikey=" + Almacen.leer(c, Almacen.KEY);
        return SOCKET.newWebSocket(new Request.Builder().url(url).build(), oyente);
    }
}
