package com.cofisem.ajustadores;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Sonido, vibración, notificación y pantalla de la alarma.
 * Todo corre en el hilo principal; suena mientras `actuales` no esté vacía.
 */
final class Alarma {

    private static final String TAG = "Alarma";
    private static final String CANAL = "siniestro_nuevo";
    private static final int NOTIFICACION = 2;

    private static final Handler PRINCIPAL = new Handler(Looper.getMainLooper());
    private static List<Alerta> actuales = new ArrayList<>();
    private static MediaPlayer reproductor;
    private static Voz voz;
    private static Vibrator vibrador;

    private Alarma() {}

    static boolean sonando() {
        return !actuales.isEmpty();
    }

    /** La alerta que se muestra: la más antigua sin atender. */
    static Alerta actual() {
        return actuales.isEmpty() ? null : actuales.get(0);
    }

    static int cuantas() {
        return actuales.size();
    }

    /** Deja sonando exactamente estas alertas (lista vacía = silencio). */
    static void poner(Context contexto, List<Alerta> alertas) {
        Context c = contexto.getApplicationContext();
        PRINCIPAL.post(() -> {
            // El servidor no conoce la prueba: una revisión no debe callarla.
            Set<String> yaMarcadas = Almacen.porEnviar(c); // Enterado picado mientras contestaba el servidor
            List<Alerta> nuevas = new ArrayList<>();
            for (Alerta a : alertas) if (!yaMarcadas.contains(String.valueOf(a.id))) nuevas.add(a);
            for (Alerta a : actuales) if (a.id == Alerta.PRUEBA) nuevas.add(a);
            aplicar(c, nuevas);
        });
    }

    static void probar(Context contexto) {
        Context c = contexto.getApplicationContext();
        PRINCIPAL.post(() -> {
            List<Alerta> nuevas = new ArrayList<>(actuales);
            for (Alerta a : nuevas) if (a.id == Alerta.PRUEBA) return;
            nuevas.add(Alerta.prueba());
            aplicar(c, nuevas);
        });
    }

    static void quitar(Context contexto, long alertaId) {
        Context c = contexto.getApplicationContext();
        PRINCIPAL.post(() -> {
            List<Alerta> quedan = new ArrayList<>();
            for (Alerta a : actuales) if (a.id != alertaId) quedan.add(a);
            aplicar(c, quedan);
        });
    }

    static void callar(Context contexto) {
        Context c = contexto.getApplicationContext();
        PRINCIPAL.post(() -> aplicar(c, new ArrayList<>()));
    }

    private static void aplicar(Context c, List<Alerta> nuevas) {
        long antes = actual() == null ? 0 : actual().id;
        int cuantasAntes = actuales.size();
        actuales = nuevas;

        if (nuevas.isEmpty()) {
            if (cuantasAntes > 0) {
                detenerSonido(c);
                c.getSystemService(NotificationManager.class).cancel(NOTIFICACION);
            }
        } else {
            if (reproductor == null) iniciarSonido(c);
            if (antes != actual().id || cuantasAntes != nuevas.size()) mostrar(c);
        }
        AlarmaActivity.refrescar();
    }

    // ── Notificación y pantalla completa ─────────────────────────
    private static void mostrar(Context c) {
        Alerta a = actual();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel canal = new NotificationChannel(CANAL, "Siniestro nuevo", NotificationManager.IMPORTANCE_HIGH);
        canal.setDescription("Alarma cuando te asignan un siniestro");
        canal.setSound(null, null); // el sonido lo pone la alarma, en bucle
        canal.enableVibration(false);
        canal.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(canal);

        int unica = (int) (a.id & 0x7fffffff);
        int banderas = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent abrir = PendingIntent.getActivity(c, unica, MainActivity.intentAbrir(c, a), banderas);
        Intent pantalla = new Intent(c, AlarmaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent completa = PendingIntent.getActivity(c, 0, pantalla, banderas);

        String detalle = a.ubicacion != null ? a.ubicacion : a.tipo;
        Notification n = new NotificationCompat.Builder(c, CANAL)
            .setSmallIcon(R.drawable.ic_notificacion)
            .setColor(0xFF13193A)
            .setContentTitle("Nuevo siniestro " + a.folio)
            .setContentText(detalle)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(detalle))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(abrir)
            .setFullScreenIntent(completa, true)
            .addAction(0, "Enterado, abrir siniestro", abrir)
            .build();
        try {
            nm.notify(NOTIFICACION, n);
        } catch (SecurityException e) {
            Log.w(TAG, "Sin permiso de notificaciones", e);
        }
        // Con la app en pantalla Android solo enseña el aviso de arriba: se abre la pantalla de alarma.
        if (MainActivity.visible) c.startActivity(pantalla);
    }

    // ── Sonido y vibración ───────────────────────────────────────
    private static void iniciarSonido(Context c) {
        AudioManager audio = c.getSystemService(AudioManager.class);
        boolean enLlamada = audio.getMode() == AudioManager.MODE_IN_CALL || audio.getMode() == AudioManager.MODE_IN_COMMUNICATION;
        if (!enLlamada) {
            try {
                if (!Almacen.prefs(c).contains(Almacen.VOLUMEN_PREVIO)) {
                    Almacen.prefs(c).edit().putInt(Almacen.VOLUMEN_PREVIO, audio.getStreamVolume(AudioManager.STREAM_ALARM)).apply();
                }
                audio.setStreamVolume(AudioManager.STREAM_ALARM, audio.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
            } catch (SecurityException e) {
                Log.w(TAG, "No se pudo subir el volumen de alarma", e);
            }
        }
        AudioAttributes atributos = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(atributos);
            mp.setDataSource(c, Uri.parse("android.resource://" + c.getPackageName() + "/" + R.raw.alarma));
            mp.setLooping(true);
            mp.prepare();
            mp.start();
            reproductor = mp;
            voz = new Voz(c, mp, atributos);
        } catch (Exception e) {
            Log.e(TAG, "No se pudo reproducir la alarma", e);
        }

        vibrador = c.getSystemService(Vibrator.class);
        if (vibrador != null && vibrador.hasVibrator()) {
            VibrationEffect efecto = VibrationEffect.createWaveform(new long[] { 0, 800, 400 }, 0);
            if (Build.VERSION.SDK_INT >= 33) {
                vibrador.vibrate(efecto, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
            } else {
                vibrador.vibrate(efecto, atributos);
            }
        }
    }

    private static void detenerSonido(Context c) {
        if (voz != null) {
            voz.callar();
            voz = null;
        }
        if (reproductor != null) {
            try {
                reproductor.stop();
            } catch (IllegalStateException e) {
                Log.w(TAG, "La alarma ya estaba detenida", e);
            }
            reproductor.release();
            reproductor = null;
        }
        if (vibrador != null) {
            vibrador.cancel();
            vibrador = null;
        }
        restaurarVolumen(c);
    }

    /** También se llama al arrancar, por si el sistema cerró la app mientras sonaba. */
    static void restaurarVolumen(Context c) {
        int previo = Almacen.prefs(c).getInt(Almacen.VOLUMEN_PREVIO, -1);
        if (previo < 0) return;
        try {
            c.getSystemService(AudioManager.class).setStreamVolume(AudioManager.STREAM_ALARM, previo, 0);
        } catch (SecurityException e) {
            Log.w(TAG, "No se pudo restaurar el volumen", e);
        }
        Almacen.prefs(c).edit().remove(Almacen.VOLUMEN_PREVIO).apply();
    }
}
