# App Android de ajustadores

Capacitor: empaqueta las pantallas de `../src/features/ajustador` (las mismas de la web) y les agrega una alarma nativa.
Un cambio en esas pantallas llega a la web al publicar y a la app hasta instalar un APK nuevo.

## Compilar el APK

Requiere Node 24, Java 21 y el SDK de Android (plataforma 37).

1. `pnpm install` en la raíz y también en `movil/`.
2. Copia `cofisem-ajustadores.jks` y `firma.properties` a `movil/android/`. No están en el repositorio.
   **Sin esa misma llave, los celulares no aceptan la actualización** y hay que desinstalar la app.
3. En `movil/android/app/build.gradle` sube `versionCode` (+1) y `versionName`.
4. `cd movil && pnpm run apk` → `android/app/build/outputs/apk/release/app-release.apk`

## Cómo suena la alarma

1. Al asignar o reasignar un siniestro, un trigger crea la fila en `siniestros_alertas` y avisa por Realtime
   (`src/supabase/app_ajustadores.sql`).
2. `GuardiaService` recibe el aviso. Además consulta cada minuto, por si el aviso se pierde.
3. `Alarma` suena y vibra en bucle; `AlarmaActivity` sale en pantalla completa, también con el celular bloqueado.
4. Enterado (o picar la notificación) guarda la hora en `enterado_at` y abre el siniestro.

Si el celular lleva más de 3 minutos sin reportarse, el sistema llama por teléfono como antes.

`targetSdkVersion` se queda en 36: con 37, Android 17 pone más límites al sonido en segundo plano.
