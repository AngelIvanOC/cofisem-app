package com.cofisem.ajustadores;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final String ALERTA = "alerta_id";
    private static final String SINIESTRO = "siniestro_id";

    /** Si la app está en pantalla (ver Alarma.mostrar). */
    static volatile boolean visible = false;

    /** Abre la app directo en el siniestro de esta alerta y la da por enterada. */
    static Intent intentAbrir(Context c, Alerta a) {
        return new Intent(c, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(ALERTA, a.id)
            .putExtra(SINIESTRO, a.siniestroId);
    }

    @Override
    protected void onCreate(Bundle estado) {
        registerPlugin(GuardiaPlugin.class);
        super.onCreate(estado);
        EdgeToEdge.enable(this);
        if (estado == null) atender(getIntent());
        GuardiaService.iniciar(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        atender(intent);
    }

    @Override
    public void onStart() {
        super.onStart();
        visible = true;
    }

    @Override
    public void onResume() {
        super.onResume();
        // Abrió la app sin pasar por la notificación mientras suena: se le enseña la alarma.
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (visible && Alarma.sonando()) {
                startActivity(new Intent(this, AlarmaActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            }
        }, 500);
    }

    @Override
    public void onStop() {
        visible = false;
        super.onStop();
    }

    private void atender(Intent intent) {
        boolean desdeRecientes = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (desdeRecientes || !intent.hasExtra(ALERTA)) return;
        long siniestro = intent.getLongExtra(SINIESTRO, 0);
        if (siniestro > 0) GuardiaPlugin.abrirSiniestro(siniestro);
        GuardiaService.enterado(this, intent.getLongExtra(ALERTA, 0));
        setIntent(new Intent(this, MainActivity.class));
    }
}
