package com.cofisem.ajustadores;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.io.IOException;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Mantiene al ajustador localizable con la app cerrada o el celular bloqueado.
 * Dos caminos hacia la alarma, por si uno falla:
 *   1. Realtime: el servidor avisa al momento de asignar.
 *   2. Consulta cada minuto, que además le dice al servidor que el celular
 *      sigue conectado (si deja de hacerlo, el sistema llama por teléfono).
 * Todo el estado se maneja en `hilo`.
 */
public class GuardiaService extends Service {

    private static final String TAG = "Guardia";
    private static final String CANAL = "guardia";
    private static final int NOTIFICACION = 1;
    private static final long CADA_CONSULTA = 60_000;
    private static final long CADA_REINTENTO = 10_000;
    private static final long CADA_LATIDO = 25_000;
    private static final long CADA_VIGILANCIA = 10 * 60_000;

    /** elapsedRealtime de la última consulta que contestó el servidor. */
    private static volatile long ultimaRespuesta = 0;

    private HandlerThread hilo;
    private Handler h;
    private PowerManager.WakeLock despierto;
    private ConnectivityManager.NetworkCallback red;
    private WebSocket socket;
    private boolean latidoSinRespuesta;
    private long esperaSocket = 5_000;

    private final Runnable consultar = this::consultar;
    private final Runnable latir = this::latir;
    private final Runnable conectar = this::conectar;

    static boolean conectada() {
        return ultimaRespuesta > 0 && SystemClock.elapsedRealtime() - ultimaRespuesta < 150_000;
    }

    static void iniciar(Context c) {
        if (!Almacen.vinculado(c)) return;
        programarVigilancia(c);
        try {
            ContextCompat.startForegroundService(c, new Intent(c, GuardiaService.class));
        } catch (IllegalStateException e) {
            // Android no deja arrancar desde segundo plano sin la excepción de batería; la vigilancia reintenta.
            Log.w(TAG, "No se pudo iniciar la guardia", e);
        }
    }

    static void detener(Context c) {
        c.getSystemService(AlarmManager.class).cancel(vigilancia(c));
        c.stopService(new Intent(c, GuardiaService.class));
        ultimaRespuesta = 0;
        Alarma.callar(c);
    }

    /** El ajustador marcó Enterado: calla al instante y avisa al servidor en cuanto haya señal. */
    static void enterado(Context c, long alertaId) {
        if (alertaId > 0) Almacen.agregarPorEnviar(c, alertaId);
        Alarma.quitar(c, alertaId);
        if (alertaId > 0) iniciar(c);
    }

    // ── Vigilancia: si el sistema mata el servicio, se vuelve a levantar ──
    static void programarVigilancia(Context c) {
        c
            .getSystemService(AlarmManager.class)
            .setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + CADA_VIGILANCIA, vigilancia(c));
    }

    private static PendingIntent vigilancia(Context c) {
        Intent i = new Intent(c, ArranqueReceiver.class).setAction(ArranqueReceiver.VIGILAR);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // ── Ciclo de vida ────────────────────────────────────────────
    @SuppressLint("WakelockTimeout")
    @Override
    public void onCreate() {
        super.onCreate();
        ponerEnPrimerPlano();
        if (!Alarma.sonando()) Alarma.restaurarVolumen(this);

        hilo = new HandlerThread("guardia");
        hilo.start();
        h = new Handler(hilo.getLooper());

        // Sin esto el procesador se duerme con la pantalla apagada y la alarma llegaría tarde.
        despierto = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "cofisem:guardia");
        despierto.acquire();

        red = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(@NonNull Network network) {
                h.post(() -> {
                    esperaSocket = 5_000;
                    programar(consultar, 0);
                    programar(conectar, 500);
                });
            }
        };
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(red);
        programar(conectar, 0);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ponerEnPrimerPlano(); // cada startForegroundService exige su startForeground
        if (!Almacen.vinculado(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        programar(consultar, 0);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        getSystemService(ConnectivityManager.class).unregisterNetworkCallback(red);
        h.removeCallbacksAndMessages(null);
        h.post(this::cerrarSocket);
        hilo.quitSafely();
        if (despierto.isHeld()) despierto.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void ponerEnPrimerPlano() {
        NotificationChannel canal = new NotificationChannel(CANAL, "Guardia activa", NotificationManager.IMPORTANCE_LOW);
        canal.setDescription("Aviso fijo mientras puedes recibir siniestros");
        canal.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(canal);

        Intent abrir = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification n = new NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_notificacion)
            .setColor(0xFF13193A)
            .setContentTitle("Guardia activa")
            .setContentText("Sonará una alarma cuando te asignen un siniestro")
            .setOngoing(true)
            .setContentIntent(PendingIntent.getActivity(this, 1, abrir, PendingIntent.FLAG_IMMUTABLE))
            .build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICACION, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICACION, n);
        }
    }

    private void programar(Runnable r, long espera) {
        h.removeCallbacks(r);
        h.postDelayed(r, espera);
    }

    // ── Consulta al servidor ─────────────────────────────────────
    private void consultar() {
        String token = Almacen.leer(this, Almacen.TOKEN);
        if (token == null) {
            stopSelf();
            return;
        }
        try {
            for (String id : Almacen.porEnviar(this)) {
                Servidor.rpc(this, "ajustador_alerta_enterado", new JSONObject().put("p_token", token).put("p_alerta_id", Long.parseLong(id)));
                Almacen.quitarPorEnviar(this, id);
            }
            JSONObject r = new JSONObject(Servidor.rpc(this, "ajustador_alertas_pendientes", new JSONObject().put("p_token", token)));
            if (!token.equals(Almacen.leer(this, Almacen.TOKEN))) return; // cambió de usuario mientras contestaba

            if (!r.optBoolean("vinculado")) {
                Log.w(TAG, "Celular desvinculado por el servidor");
                Almacen.olvidar(this);
                detener(this);
                return;
            }
            ultimaRespuesta = SystemClock.elapsedRealtime();

            Alarma.poner(this, Alerta.lista(r.getJSONArray("alertas")));
            programar(consultar, Almacen.porEnviar(this).isEmpty() ? CADA_CONSULTA : 0);
        } catch (IOException | JSONException e) {
            // Sin señal: lo que esté sonando sigue sonando.
            Log.w(TAG, "Consulta sin respuesta: " + e.getMessage());
            programar(consultar, CADA_REINTENTO);
        }
    }

    // ── Aviso inmediato (Supabase Realtime) ──────────────────────
    private void conectar() {
        cerrarSocket();
        String canal = Almacen.leer(this, Almacen.CANAL);
        if (canal == null) return;
        latidoSinRespuesta = false;
        socket = Servidor.socket(this, new WebSocketListener() {
            @Override
            public void onOpen(@NonNull WebSocket ws, @NonNull Response r) {
                enHilo(ws, () -> {
                    ws.send(
                        "{\"topic\":\"realtime:" +
                            canal +
                            "\",\"event\":\"phx_join\",\"payload\":{\"config\":{\"broadcast\":{\"ack\":false,\"self\":false}," +
                            "\"presence\":{\"enabled\":false},\"private\":false}},\"ref\":\"1\",\"join_ref\":\"1\"}"
                    );
                    programar(latir, CADA_LATIDO);
                });
            }

            @Override
            public void onMessage(@NonNull WebSocket ws, @NonNull String texto) {
                enHilo(ws, () -> recibir(texto));
            }

            @Override
            public void onClosed(@NonNull WebSocket ws, int codigo, @NonNull String razon) {
                enHilo(ws, GuardiaService.this::reconectar);
            }

            @Override
            public void onFailure(@NonNull WebSocket ws, @NonNull Throwable t, Response r) {
                enHilo(ws, GuardiaService.this::reconectar);
            }
        });
    }

    /** Pasa al hilo de la guardia e ignora mensajes de un socket ya reemplazado. */
    private void enHilo(WebSocket ws, Runnable r) {
        h.post(() -> {
            if (ws == socket) r.run();
        });
    }

    private void recibir(String texto) {
        try {
            JSONObject m = new JSONObject(texto);
            String evento = m.optString("event");
            if ("phx_reply".equals(evento)) {
                latidoSinRespuesta = false;
                boolean ok = "ok".equals(m.getJSONObject("payload").optString("status"));
                if (!ok) {
                    reconectar();
                } else if ("1".equals(m.optString("ref"))) {
                    esperaSocket = 5_000;
                    programar(consultar, 0); // por si asignaron algo mientras no había conexión
                }
            } else if ("broadcast".equals(evento)) {
                programar(consultar, 0);
            } else if ("phx_error".equals(evento) || "phx_close".equals(evento)) {
                reconectar();
            }
        } catch (JSONException e) {
            Log.w(TAG, "Mensaje no reconocido", e);
        }
    }

    private void latir() {
        if (socket == null) return;
        if (latidoSinRespuesta) {
            reconectar();
            return;
        }
        latidoSinRespuesta = true;
        socket.send("{\"topic\":\"phoenix\",\"event\":\"heartbeat\",\"payload\":{},\"ref\":\"h\"}");
        programar(latir, CADA_LATIDO);
    }

    private void reconectar() {
        cerrarSocket();
        programar(conectar, esperaSocket);
        esperaSocket = Math.min(esperaSocket * 2, 60_000);
    }

    private void cerrarSocket() {
        h.removeCallbacks(latir);
        if (socket != null) {
            WebSocket anterior = socket;
            socket = null;
            anterior.cancel();
        }
    }
}
