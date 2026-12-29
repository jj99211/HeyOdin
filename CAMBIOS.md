# Cambios de HeyOdin

## 1.16 (29/12/2026)

- **El tiempo en la zona de una ruta**: con la ruta abierta, 🌦️ enseña en el mapa las nubes, la precipitación y el viento de toda la zona del track, hora a hora, durante tres días. Se mueve con la barra o con ▶, y al tocar el mapa se ve la previsión de ese punto.
- La última previsión de cada ruta queda guardada para verla sin cobertura.

## 1.15 (29/12/2026)

- El resumen del tiempo llega un día más lejos: los tres días siguientes, además de las próximas 24 horas.
- El botón «Abrir sin moverme» se llama ahora «Abrir el último mapa».

## 1.14 (29/12/2026)

- **El tiempo a tres días**: debajo de las próximas 24 horas, un resumen de mañana y de pasado mañana, con la temperatura mínima y máxima, las nubes, la precipitación y el viento.
- La tabla del tiempo indica la unidad del viento (km/h).
- En «El cielo», «Esta noche» enseña la noche que viene desde que sale el Sol. Antes, hasta mediodía seguía enseñando la anterior.

## 1.13 (27/12/2026)

- La previsión del tiempo se puede cerrar, con el botón de arriba o el de abajo, y se queda cerrada hasta que vuelvas a pedirla. Mientras está cerrada no se descarga nada ni se envía tu posición.
- Con mala cobertura, la gráfica del tiempo sale en cuanto llega, sin esperar al mapa, que se carga después. Si una descarga se atasca, se reintenta.

## 1.12 (27/12/2026)

- **El tiempo**, en la tarjeta «El cielo»: temperatura, nubes, precipitación y viento de las próximas 24 horas donde estás, con la hora del amanecer y del anochecer, en una gráfica por horas.
- **Mapa comarcal** de unos 40 km a la redonda con las nubes, la lluvia y el viento, que cambia al mover la barra de las horas o al pulsar ▶.
- La última previsión queda guardada para verla sin cobertura. Los datos son de Open-Meteo, que recibe la posición redondeada a 1 km y solo si pides el tiempo.
- La tarjeta «El cielo» pasa delante de «Mis rutas en HeyOdin».
- **Aviso de versión nueva**: si sale una mientras tienes la aplicación abierta, una franja permite actualizar en el momento o dejarlo para luego. Nunca se recarga sola.
- Al cambiar de una ruta a otra con distinto mapa, ya no se piden imágenes de un nivel que no existe.

## 1.11 (24/12/2026)

- **El cielo sigue al móvil**: apunta al cielo con la parte de atrás del teléfono y la pantalla enseña lo que tienes delante. Si arrastras con el dedo, deja de seguirlo; 🧭 vuelve a apuntar.
- «Ajustar»: si la brújula no acierta, se arrastra el cielo hasta que la Luna o una estrella coincida con la real.
- Al buscar un astro mientras apuntas, una flecha dice hacia dónde mover el móvil.

## 1.10 (24/12/2026)

- **El cielo**, pantalla nueva que funciona sin cobertura: estrellas visibles a simple vista, constelaciones con su nombre en español, Vía Láctea, Luna con su fase y planetas, desde tu posición o desde el punto elegido en el mapa (✨).
- Al tocar un astro: qué es, hacia dónde mirar, a qué altura y cuándo sale, está más alto y se pone. También se puede buscar por su nombre.
- «Esta noche»: puesta y salida del Sol, noche cerrada, Luna y planetas que se ven. Se puede cambiar la fecha y la hora.
- Luz roja, para no deslumbrarte.

## 1.09 (19/12/2026)

- Iconos según lo que es cada sitio, no solo según su categoría: las iglesias ya no llevan un castillo, y se distinguen, por ejemplo, museos, ruinas, miradores, cascadas, playas, bares, panaderías, comida rápida, áreas de autocaravanas, duchas, centros de salud y bancos. Los merenderos llevan una mesa de picnic y las lavanderías, una lavadora.
- La ficha dice también qué es: bar, panadería, merendero, centro de salud…
- En lo descargado con versiones anteriores, parte de los iconos nuevos no aparece hasta volver a descargar los servicios.

## 1.08 (19/12/2026)

- El mapa ya no mezcla estilos: «Buscar aquí» usa siempre el IGN Base y cada ruta, el de su mapa guardado. Con cobertura, lo que falta del mapa se pide a internet mientras se mira, en lugar de quedar vacío o borroso. Sin cobertura se sigue viendo lo guardado.
- En el mapa, cuando hay más servicios de los que caben (400), se reparten por toda la pantalla y se avisa de que hay que ampliar para verlos todos. Antes se dibujaban los primeros de la lista y se llenaba solo una esquina.
- Servidor propio: si se escribe la dirección acabada en `/api/status` (la de comprobación), se corrige sola a `/api/interpreter`. Antes se daba por buena, pero las búsquedas iban a los servidores públicos.

## 1.07 (19/12/2026)

- El servidor propio de Overpass puede estar en otro ordenador de la red local (`http://192.168.…`), también desde el móvil: Chrome pide permiso una vez. Basta con escribir la IP y el puerto. Texto más claro y ayuda desplegable, «Cómo tener un servidor propio».
- Fuera de casa, el servidor propio se descarta en unos segundos y se usan los públicos, también si deja de responder a mitad de una descarga o si otro aparato tiene su misma IP en otra red.

## 1.06 (19/12/2026)

- Portada más clara, en tarjetas con cabecera de color, como VenB móvil. La principal es la del programa: «Buscar aquí», «Abrir sin moverme», «Borrar» y «Qué buscar». Debajo, «Mis rutas en HeyOdin», con «Añadir una ruta», y al final, en azul, las rutas guardadas en VenB móvil. No cambia lo que hace la aplicación ni lo que tengas guardado.

## 1.05 (17/12/2026)

- El número de versión se ve en la cabecera, junto al nombre.

## 1.04 (17/12/2026)

- Ocho categorías nuevas: **Puertos y collados** (con su altitud), **Zonas de baño y piscinas** (playas, zonas de baño y piscinas abiertas al público), **Máquinas expendedoras** (comida, bebida y cámaras de bici), **Desfibriladores**, **Lavanderías** y **Consignas de equipaje**, que vienen marcadas; y **Fuentes sin confirmar si son potables** (con un aviso en su ficha) y **Aparcabicis**, sin marcar porque en las ciudades hay cientos.
- Si ya habías elegido tus categorías, se conservan y se añaden una sola vez las nuevas que vienen marcadas.
- Las fuentes que OpenStreetMap marca como potables salen ahora en «Agua potable» (antes, solo los grifos, manantiales y puntos de agua).

## 1.03 (17/12/2026)

- Dos categorías nuevas, en el grupo «Qué ver»: **Patrimonio** (iglesias y otros lugares de culto, museos, galerías, obras de arte, atracciones, parques temáticos, monumentos, castillos, ruinas y yacimientos) y **Naturaleza y miradores** (miradores, cimas con su altitud, cuevas y cascadas). No vienen marcadas: se eligen en «Qué buscar» o con ☰. Las placas conmemorativas no se incluyen, porque en las ciudades hay cientos.
- Las rutas y zonas guardadas con versiones anteriores no traen esas categorías: si las eliges, HeyOdin avisa de que hay que actualizar la ruta o repetir «Buscar aquí».
- Servidor propio de Overpass: además de una dirección `https://`, vale uno que esté en el mismo ordenador (`http://127.0.0.1`). Se usa el primero cuando responde; si no, los servidores públicos, como siempre. Si no responde, no se vuelve a probar hasta pasados 2 minutos, para no retrasar cada tramo fuera de casa.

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
