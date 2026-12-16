# EG4 Web Monitor

Inversores híbridos EG4 y Luxpower: solar, batería, red, en local o mediante la nube

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **EG4 Web Monitor** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** y rellene:

- Número de serie: impreso en la etiqueta del inversor (obligatorio). Identifica el dispositivo en Gladys.
- Conexión local (opcional): dirección, puerto (502 por defecto) e ID de unidad de una pasarela Modbus TCP conectada al puerto RS485 del inversor. Nada sale de su casa.
- Conexión en la nube (opcional): el portal (EG4 Electronics, Luxpower Europa o América), la cuenta y la contraseña del sitio de supervisión de EG4.
- Opciones: intervalo de actualización (mínimo 60 s) y umbral de batería baja.

Con ambos canales, el interruptor estándar **Preferir la conexión local** decide cuál se lee primero; el otro es el respaldo y se muestra como una insignia degradada en el dispositivo.

Use **Probar la conexión** para comprobar los ajustes. Después, en la pestaña **Descubrimiento**, añada el inversor.

## Dispositivos

Un dispositivo por inversor, de solo lectura: potencia solar y energía del día, nivel de batería, tensión, potencia de carga y descarga, consumo, inyección y tensión de la red, consumo de la casa y temperatura del inversor.

## Escenas y paneles

- Disparadores: **Batería baja** (bajo el umbral), **Estado de la red cambiado** (cortada o restablecida), **Fallo del inversor** (nuevo código de fallo). Cada uno se activa una vez por cambio.
- Acción: **Actualizar los datos del inversor**, con el nivel de batería, la potencia solar y la disponibilidad de la red como salidas.
- Widget: **Estado del inversor**, con mosaicos en directo (batería, solar, casa, red), la conexión, el estado de la red y de los fallos, y un botón de actualización.

## Notas

- El modo local lee los registros de entrada estándar de Luxpower por Modbus TCP; el modo nube usa la misma API web que el sitio de supervisión de EG4, no documentada oficialmente y que puede cambiar.
- El dongle WiFi de EG4 (puerto 8000) no es compatible: use una pasarela Modbus TCP.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-eg4-web-monitor/issues).
