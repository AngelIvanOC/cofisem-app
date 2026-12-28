package com.cofisem.ajustadores;

import android.app.KeyguardManager;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import java.lang.ref.WeakReference;

/** Pantalla completa de la alarma, también sobre el celular bloqueado. Solo se quita con Enterado. */
public class AlarmaActivity extends AppCompatActivity {

    private static WeakReference<AlarmaActivity> abierta = new WeakReference<>(null);

    /** Ya marcó Enterado: falta desbloquear y abrir la app. */
    private boolean saliendo = false;

    /** Hilo principal: actualiza la pantalla abierta, o la cierra si ya no hay nada que atender. */
    static void refrescar() {
        AlarmaActivity a = abierta.get();
        if (a != null) a.pintar();
    }

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(R.layout.activity_alarma);
        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        // Atrás no calla la alarma.
                    }
                }
            );
        abierta = new WeakReference<>(this);
        pintar();
    }

    @Override
    protected void onDestroy() {
        if (abierta.get() == this) abierta.clear();
        super.onDestroy();
    }

    private void pintar() {
        if (saliendo) return;
        Alerta a = Alarma.actual();
        if (a == null) {
            finish();
            return;
        }
        texto(R.id.folio, a.folio);
        texto(R.id.tipo, a.tipo);
        texto(R.id.ubicacion, a.ubicacion);
        int mas = Alarma.cuantas() - 1;
        texto(R.id.mas, mas <= 0 ? null : mas == 1 ? "Tienes otro siniestro nuevo después de este" : "Tienes otros " + mas + " siniestros nuevos después de este");
        findViewById(R.id.enterado).setOnClickListener((v) -> marcarEnterado(a));
    }

    private void marcarEnterado(Alerta a) {
        saliendo = true;
        if (a.siniestroId > 0) GuardiaPlugin.abrirSiniestro(a.siniestroId);
        GuardiaService.enterado(this, a.id); // calla de inmediato, aunque siga bloqueado

        KeyguardManager bloqueo = getSystemService(KeyguardManager.class);
        if (bloqueo.isKeyguardLocked()) {
            // Pide PIN o huella y enseña el siniestro.
            bloqueo.requestDismissKeyguard(
                this,
                new KeyguardManager.KeyguardDismissCallback() {
                    @Override
                    public void onDismissSucceeded() {
                        abrirApp();
                    }

                    @Override
                    public void onDismissCancelled() {
                        abrirApp();
                    }

                    @Override
                    public void onDismissError() {
                        abrirApp();
                    }
                }
            );
        } else {
            abrirApp();
        }
    }

    private void abrirApp() {
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        // Con otro siniestro en espera, esta misma pantalla lo muestra enseguida (onNewIntent).
        if (saliendo) finish();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        saliendo = false;
        pintar();
    }

    private void texto(int id, String valor) {
        TextView t = findViewById(id);
        t.setText(valor);
        t.setVisibility(valor == null || valor.isEmpty() ? View.GONE : View.VISIBLE);
    }
}
