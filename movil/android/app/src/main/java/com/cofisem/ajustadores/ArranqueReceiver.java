package com.cofisem.ajustadores;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Reactiva la guardia al encender el celular, al actualizar la app y cada 10 minutos por si el sistema la cerró. */
public class ArranqueReceiver extends BroadcastReceiver {

    static final String VIGILAR = "com.cofisem.ajustadores.VIGILAR";

    @Override
    public void onReceive(Context c, Intent intent) {
        String accion = intent.getAction();
        if (
            VIGILAR.equals(accion) || Intent.ACTION_BOOT_COMPLETED.equals(accion) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(accion)
        ) {
            GuardiaService.iniciar(c);
        }
    }
}
