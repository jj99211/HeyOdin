# Cambios de HeyOdin

## 1.02 (15/12/2026)

- Botón **📲 Instalar** en la portada, siempre visible mientras HeyOdin no esté instalada. Si el navegador permite instalarla (Chrome), lo hace al pulsarlo; si no (iPhone, Firefox, Samsung, Vivaldi y otros, o si se ha abierto dentro de WhatsApp, Gmail…), explica los pasos para ese navegador. Es `instalar.js`, el mismo que usa DragonFly móvil.
- iPhone y iPad: icono propio de 180 px para la pantalla de inicio (antes podía salir solo una letra) y se abre a pantalla completa, sin la barra de Safari. En el iPhone, el botón «Instalar» explica cómo añadirla, porque Safari no deja instalarla con un botón.
- Contador anónimo de instalaciones y aperturas, como el de VenB móvil (`contador/contador.php`): la página de descargas del blog muestra las cifras del mes, del año y el total. No se envía nada del móvil ni de quien la usa.

## 1.01 (15/12/2026)

- Descarga de servicios: el progreso dice qué servidor está respondiendo y cuántos segundos lleva («maps.mail.ru · tramo 2 de 7 · 35 s»), para que no parezca colgada.
- Se prueba primero el último servidor que respondió bien.
- Más respeto por los servidores públicos de OpenStreetMap, como piden sus administradores: si uno responde que está saturado (429), no se le vuelve a preguntar en 30 s (si lo están todos, se espera y se intenta una vez más); los fallos rápidos se reintentan como mucho 3 veces, a los 3 y a los 8 s, en lugar de 8 veces seguidas.
- La pantalla se mantiene encendida mientras se descargan los servicios y el mapa (si se apaga, Android puede cortar la descarga).
- Nuevo nombre: **HeyOdin** (antes OdinGeo). Cambian la dirección en el blog (`/uploads/heyodin/`), el logo `heyodin.png` y el prefijo de lo que guarda en el móvil (`heyodin-…`): las rutas y zonas guardadas con OdinGeo 1.00 no se conservan.
- Logo nuevo: una lupa con Odín Caminante sobre un mapa de papel plegado, con curvas de nivel y el track de VenB. El icono de instalación llena todo el cuadrado, para que Android no lo recorte.
- Menú de categorías: el grupo «Vehículos» pasa a llamarse «Vehículos a motor» (la bici está en su propio grupo).

## 1.00 (12/12/2026)

- Primera versión publicada, con el nombre OdinGeo, en el blog (`https://www.vivirenbici.es/uploads/odingeo/`) y en GitHub.
- Distancias por defecto: servicios a 2 km del track (antes 1 km) y «Buscar aquí» en 5 km (antes 3 km), con el mapa detallado ampliado a esos 5 km.
- Servidor propio de Overpass (portada, «Servidor de OpenStreetMap»): si responde en unos segundos se usa el primero; si no, los públicos.
- Un servidor público que veta las consultas («banned») se salta durante 7 días.

## 0.01 (12/12/2026)

- Primera versión, en desarrollo, a partir de DragonFly móvil 1.10: categorías de servicios, rutas (GPX, `.venb.json` y rutas de VenB móvil), «Buscar aquí» con mapa detallado, ficha de cada servicio con horario, dirección, distancia y enlace a Google Maps, y créditos.
