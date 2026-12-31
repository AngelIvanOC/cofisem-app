package com.cofisem.ajustadores;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/** Puente entre las pantallas web y la guardia nativa. */
@CapacitorPlugin(
    name = "Guardia",
    permissions = @Permission(alias = "notificaciones", strings = { Manifest.permission.POST_NOTIFICATIONS })
)
public class GuardiaPlugin extends Plugin {

    private static GuardiaPlugin instancia;
    private static long siniestroPorAbrir = 0;

    /** Desde la alarma o la notificación. Si la web aún no carga, lo recoge después con siniestroPorAbrir(). */
    static void abrirSiniestro(long id) {
        siniestroPorAbrir = id;
        if (instancia != null) instancia.notifyListeners("abrirSiniestro", new JSObject());
    }

    @Override
    public void load() {
        instancia = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (instancia == this) instancia = null;
    }

    @PluginMethod
    public void siniestroPorAbrir(PluginCall call) {
        call.resolve(new JSObject().put("id", siniestroPorAbrir));
        siniestroPorAbrir = 0;
    }

    // ── Vínculo ──────────────────────────────────────────────────
    @PluginMethod
    public void vincular(PluginCall call) {
        Almacen.vincular(
            getContext(),
            call.getString("url"),
            call.getString("key"),
            call.getString("token"),
            call.getString("canal"),
            call.getString("usuarioId")
        );
        GuardiaService.detener(getContext()); // reinicia con el canal nuevo
        GuardiaService.iniciar(getContext());
        call.resolve();
    }

    @PluginMethod
    public void desvincular(PluginCall call) {
        Context c = getContext();
        String url = Almacen.leer(c, Almacen.URL);
        String key = Almacen.leer(c, Almacen.KEY);
        String token = Almacen.leer(c, Almacen.TOKEN);
        Almacen.olvidar(c);
        GuardiaService.detener(c);
        call.resolve();
        if (token == null) return;
        new Thread(() -> {
            try {
                Servidor.rpc(url, key, "ajustador_desvincular_dispositivo", new JSONObject().put("p_token", token));
            } catch (IOException | JSONException e) {
                // Sin señal no importa: a los 3 minutos sin reportarse, el sistema vuelve a llamar por teléfono.
            }
        })
            .start();
    }

    @PluginMethod
    public void estado(PluginCall call) {
        Context c = getContext();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        call.resolve(
            new JSObject()
                .put("usuarioId", Almacen.vinculado(c) ? Almacen.leer(c, Almacen.USUARIO) : null)
                .put("conectada", GuardiaService.conectada())
                .put("notificaciones", NotificationManagerCompat.from(c).areNotificationsEnabled())
                .put("bateria", c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName()))
                .put("pantalla", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent())
                .put("fabricante", Build.MANUFACTURER.toLowerCase(Locale.ROOT))
                .put("modelo", Build.MANUFACTURER + " " + Build.MODEL + " (Android " + Build.VERSION.RELEASE + ")")
                .put("version", BuildConfig.VERSION_NAME)
        );
    }

    @PluginMethod
    public void probarAlarma(PluginCall call) {
        Context c = getContext().getApplicationContext();
        new Handler(Looper.getMainLooper()).postDelayed(() -> Alarma.probar(c), call.getInt("espera", 0));
        call.resolve();
    }

    // ── Permisos ─────────────────────────────────────────────────
    @PluginMethod
    public void pedirNotificaciones(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notificaciones") != PermissionState.GRANTED) {
            requestPermissionForAlias("notificaciones", call, "trasPedirNotificaciones");
        } else {
            if (!NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) abrirNotificaciones();
            call.resolve();
        }
    }

    @PermissionCallback
    private void trasPedirNotificaciones(PluginCall call) {
        // Negado para siempre: Android ya no pregunta, hay que ir a Ajustes.
        if (getPermissionState("notificaciones") == PermissionState.DENIED) abrirNotificaciones();
        call.resolve();
    }

    private void abrirNotificaciones() {
        abrir(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
    }

    @SuppressLint("BatteryLife")
    @PluginMethod
    public void abrirAjuste(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        Intent detalle = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app);
        switch (call.getString("cual", "")) {
            case "bateria":
                abrir(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, app), detalle);
                break;
            case "pantalla":
                abrir(new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", app), detalle);
                break;
            case "inicio":
                abrir(
                    pantallaDe("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
                    pantallaDe("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
                    pantallaDe("com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"),
                    pantallaDe("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
                    pantallaDe("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
                    pantallaDe("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
                    detalle
                );
                break;
            case "bloqueo":
                abrir(
                    new Intent("miui.intent.action.APP_PERM_EDITOR").putExtra("extra_pkgname", getContext().getPackageName()),
                    detalle
                );
                break;
            default:
                abrir(detalle);
        }
        call.resolve();
    }

    private static Intent pantallaDe(String paquete, String clase) {
        return new Intent().setComponent(new ComponentName(paquete, clase));
    }

    /** Abre la primera pantalla que exista en este celular. */
    private void abrir(Intent... opciones) {
        for (Intent i : opciones) {
            try {
                getActivity().startActivity(i);
                return;
            } catch (ActivityNotFoundException | SecurityException e) {
                // No existe en esta marca: se intenta la siguiente.
            }
        }
    }

    // ── Archivos (los PDF que en la web se bajan con el navegador) ──
    @PluginMethod
    public void guardarArchivo(PluginCall call) {
        String nombre = call.getString("nombre", "documento.pdf");
        String mime = call.getString("mime", "application/pdf");
        byte[] datos = Base64.decode(call.getString("datos", ""), Base64.DEFAULT);
        try {
            Uri uri = Build.VERSION.SDK_INT >= 29 ? guardarEnDescargas(nombre, mime, datos) : guardarEnApp(nombre, datos);
            call.resolve(new JSObject().put("uri", uri.toString()).put("mime", mime));
        } catch (IOException e) {
            call.reject("No se pudo guardar el archivo", e);
        }
    }

    @androidx.annotation.RequiresApi(29)
    private Uri guardarEnDescargas(String nombre, String mime, byte[] datos) throws IOException {
        ContentResolver cr = getContext().getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, nombre);
        v.put(MediaStore.Downloads.MIME_TYPE, mime);
        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Cofisem");
        Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (uri == null) throw new IOException("Descargas no disponible");
        try (OutputStream s = cr.openOutputStream(uri)) {
            if (s == null) throw new IOException("Descargas no disponible");
            s.write(datos);
        } catch (IOException e) {
            cr.delete(uri, null, null);
            throw e;
        }
        return uri;
    }

    private Uri guardarEnApp(String nombre, byte[] datos) throws IOException {
        File f = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), nombre.replaceAll("[/\\\\]", "-"));
        try (FileOutputStream s = new FileOutputStream(f)) {
            s.write(datos);
        }
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
    }

    @PluginMethod
    public void abrirArchivo(PluginCall call) {
        Intent ver = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(Uri.parse(call.getString("uri")), call.getString("mime"))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            getActivity().startActivity(ver);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No hay una app para abrir este archivo");
        }
    }
}
