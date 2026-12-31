package com.cofisem.ajustadores;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import java.util.Locale;

/**
 * Dice "Siniestro nuevo" entre repeticiones de la alarma, con la voz del propio celular.
 * El tono nunca se detiene: solo baja a cero mientras habla. Si no hay voz en español,
 * falla o se tarda, el tono sigue igual. Todo corre en el hilo principal.
 */
final class Voz {

    private static final String TAG = "Voz";
    private static final String FRASE = "Siniestro nuevo";
    private static final long CADA = 4_000; // dos vueltas del tono, que dura 2 segundos
    private static final long LIMITE = 4_000;

    private final Handler h = new Handler(Looper.getMainLooper());
    private final MediaPlayer tono;
    private TextToSpeech motor;
    private int turno = 0;

    Voz(Context c, MediaPlayer tono, AudioAttributes atributos) {
        this.tono = tono;
        motor = new TextToSpeech(c, (estado) -> h.post(() -> preparar(estado, atributos)));
    }

    private void preparar(int estado, AudioAttributes atributos) {
        if (motor == null) return; // ya marcó Enterado
        if (estado != TextToSpeech.SUCCESS || motor.setLanguage(new Locale("es", "MX")) < TextToSpeech.LANG_AVAILABLE) {
            Log.w(TAG, "El celular no tiene voz en español");
            callar();
            return;
        }
        motor.setAudioAttributes(atributos);
        motor.setOnUtteranceProgressListener(
            new UtteranceProgressListener() {
                @Override
                public void onStart(String id) {}

                @Override
                public void onDone(String id) {
                    h.post(() -> terminar(id));
                }

                @Override
                public void onError(String id) {
                    h.post(() -> terminar(id));
                }
            }
        );
        h.postDelayed(this::hablar, CADA);
    }

    private void hablar() {
        if (motor == null) return;
        String id = String.valueOf(++turno);
        tono.setVolume(0, 0);
        h.postDelayed(() -> terminar(id), LIMITE);
        if (motor.speak(FRASE, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) terminar(id);
    }

    private void terminar(String id) {
        if (motor == null || !id.equals(String.valueOf(turno))) return;
        turno++; // ignora el límite de tiempo y avisos repetidos de esta frase
        h.removeCallbacksAndMessages(null);
        tono.seekTo(0);
        tono.setVolume(1, 1);
        h.postDelayed(this::hablar, CADA);
    }

    /** Llamar antes de liberar el tono. */
    void callar() {
        h.removeCallbacksAndMessages(null);
        if (motor == null) return;
        motor.shutdown();
        motor = null;
    }
}
