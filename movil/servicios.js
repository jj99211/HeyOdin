// HeyOdin: servicios para el viajero a partir de OpenStreetMap. Categorías, consulta a Overpass, horarios y ficha.
// Sin interfaz: lo usa app.js. Los datos de OpenStreetMap son © colaboradores de OpenStreetMap (ODbL).
// HeyOdin © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const OGServ = (() => {
  // Servidores públicos de Overpass: se prueban por orden si uno no responde.
  // (12/12/2026: overpass-api.de vetaba algunos rangos de IP; kumi.systems y mail.ru fallaban a ratos)
  const OVERPASS = ["https://overpass-api.de/api/interpreter",
                    "https://overpass.kumi.systems/api/interpreter",
                    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
                    "https://overpass.private.coffee/api/interpreter"];
  // Servidor propio (opcional): se prueba el primero si responde enseguida; si no, los públicos. Puede estar en el mismo
  // ordenador (http://127.0.0.1), en la red local (http:// con una IP privada o un nombre .local: Chrome lo admite desde una web
  // HTTPS si se acepta el permiso de red local; comprobado con Chrome 158 de escritorio) o en otro sitio por HTTPS.
  // Publicada, no hay ninguno por defecto; servida en local para desarrollo (movil.sh local), el de este ordenador.
  // Un servidor que responde «banned» se salta durante VETO_DIAS.
  const PROPIO = "heyodin-overpass-propio", VETOS = "heyodin-overpass-vetos", VETO_DIAS = 7;
  const leerLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const EN_LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i;
  const PROPIO_DEF = EN_LOCAL.test(location.href) ? "http://127.0.0.1:8890/api/interpreter" : "";
  const propio = () => leerLS(PROPIO, PROPIO_DEF);
  const EN_RED = /^http:\/\/(10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}|[a-z0-9-]+\.local)(:\d+)?\//i;
  const valePropio = url => /^https:\/\//i.test(url) || EN_LOCAL.test(url) || EN_RED.test(url);
  // Completa lo que se escribe a medias: «192.168.1.50:8890» → «http://192.168.1.50:8890/api/interpreter»
  function completar(txt) {
    let u = String(txt || "").trim();
    if (!u) return "";
    if (!/^[a-z]+:\/\//i.test(u)) u = ([EN_LOCAL, EN_RED].some(r => r.test(`http://${u}/`)) ? "http://" : "https://") + u;
    if (/^https?:\/\/[^/]+\/?$/i.test(u)) return u.replace(/\/$/, "") + "/api/interpreter";
    return u.replace(/\/api(\/(status|interpreter)?)?\/?$/i, "/api/interpreter");     // «/api/status» solo sirve para comprobar
  }
  let propioCaido = 0;                     // si no responde (fuera de casa), no se vuelve a probar en 2 minutos
  function ponerPropio(url) { propioCaido = 0; localStorage.setItem(PROPIO, JSON.stringify(String(url || "").trim())); }
  function vetar(url) { const v = leerLS(VETOS, {}); v[url] = Date.now(); localStorage.setItem(VETOS, JSON.stringify(v)); }
  function publicos() {
    const v = leerLS(VETOS, {}), lim = Date.now() - VETO_DIAS * 864e5;
    const libres = OVERPASS.filter(u => !(v[u] > lim));
    return libres.length ? libres : OVERPASS;          // si todos están vetados, se vuelven a probar
  }
  const estadoURL = u => u.replace(/\/interpreter\/?$/, "/status");
  // ¿Responde el servidor propio? (fuera de casa no se alcanza: se descarta en pocos segundos)
  async function probarPropio(url = propio(), ms = 4000) {
    if (!url) return { ok: false, txt: "No hay servidor propio." };
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(estadoURL(url), { signal: c.signal, cache: "no-store" });
      const todo = await r.text();
      // en otra red, esa misma IP puede ser de otro aparato: solo vale si contesta como un Overpass
      if (r.ok && !/Connected as/i.test(todo)) return { ok: false, txt: "responde, pero no parece un servidor Overpass" };
      const txt = todo.split("\n").slice(0, 2).join(" ").slice(0, 120);
      return { ok: r.ok, txt: r.ok ? txt : `responde con un error (${r.status})` };
    } catch (e) { return { ok: false, txt: c.signal.aborted ? "no responde (¿fuera de casa?)" : "no se puede conectar (" + e.message + ")" }; }
    finally { clearTimeout(t); }
  }
  async function servidores() {
    const u = propio();
    if (!u || Date.now() - propioCaido < 120000) return publicos();
    if ((await probarPropio(u)).ok) return [u, ...publicos()];
    propioCaido = Date.now();
    return publicos();
  }

  const VENDE = /food|drink|water|coffee|sweets|snack|bread|milk|ice_cream|bicycle/;      // máquinas expendedoras: comida, bebida y cámaras de bici
  // Dibujos propios (1.09): no hay emoji de mesa de picnic ni de lavadora. Se usan como un emoji, dentro del HTML.
  const svg = d => `<svg class="dibujo" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const MESA = svg('<g fill="none" stroke-linecap="round"><path d="M8.5 6 5 20M15.5 6 19 20" stroke="#6b3a12" stroke-width="2.2"/><path d="M2 13.5h20" stroke="#a8652a" stroke-width="2.8"/><path d="M4.5 5.5h15" stroke="#c47a35" stroke-width="3.2"/></g>');
  const LAVADORA = svg('<rect x="3" y="1.5" width="18" height="21" rx="2" fill="#eef1f4" stroke="#5b6873" stroke-width="1.6"/><path d="M3 7h18" stroke="#5b6873" stroke-width="1.4"/><circle cx="17.5" cy="4.3" r="1.2" fill="#d33"/><path d="M6 4.3h5" stroke="#5b6873" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="14.6" r="5.4" fill="#cfe8f7" stroke="#5b6873" stroke-width="1.6"/><path d="M7.6 15c1.5-1.4 2.9-1.4 4.4 0s2.9 1.4 4.4 0a4.5 4.5 0 0 1-8.8 0z" fill="#3b8fd0"/>');
  // Categorías, en el orden en que se muestran. La primera que encaja se queda con el elemento.
  // g: grupo del menú; def: marcada por defecto.
  const CATS = [
    { id: "hotel", g: "Dormir", n: "Hoteles y pensiones", e: "🛏️", def: 1, t: t => /^(hotel|motel|guest_house|apartment|chalet)$/.test(t.tourism) },
    { id: "albergue", g: "Dormir", n: "Albergues", e: "🏠", def: 1, t: t => t.tourism === "hostel" },
    { id: "camping", g: "Dormir", n: "Campings y zonas de acampada", e: "⛺", def: 1, t: t => /^(camp_site|caravan_site)$/.test(t.tourism) },
    { id: "refugio", g: "Dormir", n: "Refugios", e: "🛖", def: 0, t: t => /^(alpine_hut|wilderness_hut)$/.test(t.tourism) || (t.amenity === "shelter" && /^(basic_hut|lean_to)$/.test(t.shelter_type)) },
    { id: "cafe", g: "Comer y beber", n: "Cafeterías y bares", e: "☕", def: 1, t: t => /^(cafe|bar|pub)$/.test(t.amenity) },
    { id: "restaurante", g: "Comer y beber", n: "Restaurantes", e: "🍽️", def: 1, t: t => /^(restaurant|fast_food)$/.test(t.amenity) },
    { id: "tienda", g: "Comer y beber", n: "Supermercados y tiendas de comida", e: "🛒", def: 1, t: t => /^(supermarket|convenience|bakery|greengrocer|general)$/.test(t.shop) },
    { id: "maquina", g: "Comer y beber", n: "Máquinas expendedoras", e: "🥤", def: 1, t: t => t.amenity === "vending_machine" && VENDE.test(t.vending) },
    { id: "agua", g: "Agua y descanso", n: "Agua potable", e: "🚰", def: 1, t: t => /^(drinking_water|water_point)$/.test(t.amenity) || ((t.man_made === "water_tap" || t.natural === "spring" || t.amenity === "fountain") && t.drinking_water === "yes") },
    { id: "fuente", g: "Agua y descanso", n: "Fuentes sin confirmar si son potables", e: "⛲", def: 0, t: t => (t.man_made === "water_tap" || t.natural === "spring" || t.amenity === "fountain") && t.drinking_water !== "no" },
    { id: "aseo", g: "Agua y descanso", n: "Aseos y duchas", e: "🚻", def: 0, t: t => /^(toilets|shower)$/.test(t.amenity) },
    { id: "descanso", g: "Agua y descanso", n: "Áreas de descanso", e: "🌳", def: 0, t: t => t.tourism === "picnic_site" || /^(rest_area|services)$/.test(t.highway) || (t.amenity === "shelter" && t.shelter_type !== "public_transport") },
    { id: "bano", g: "Agua y descanso", n: "Zonas de baño y piscinas", e: "🏊", def: 1, t: t => /^(swimming_area|bathing_place|water_park)$/.test(t.leisure) || t.natural === "beach" || (t.leisure === "swimming_pool" && /^(yes|public|permissive)$/.test(t.access)) || (t.leisure === "sports_centre" && /swimming/.test(t.sport)) },
    { id: "bici", g: "Bici", n: "Tiendas y talleres de bici", e: "🚲", def: 1, t: t => t.shop === "bicycle" },
    { id: "reparacion", g: "Bici", n: "Puntos de reparación de bici", e: "🔧", def: 1, t: t => t.amenity === "bicycle_repair_station" },
    { id: "recarga", g: "Bici", n: "Recarga de bici eléctrica", e: "🔌", def: 0, t: t => t.amenity === "charging_station" },
    { id: "aparcabicis", g: "Bici", n: "Aparcabicis", e: "🅿️", def: 0, t: t => t.amenity === "bicycle_parking" && !/^(private|no)$/.test(t.access) },
    { id: "gasolinera", g: "Vehículos a motor", n: "Gasolineras", e: "⛽", def: 0, t: t => t.amenity === "fuel" },
    { id: "taller", g: "Vehículos a motor", n: "Talleres de coche y moto", e: "🛠️", def: 0, t: t => /^(car_repair|motorcycle_repair|tyres)$/.test(t.shop) },
    { id: "tren", g: "Transporte", n: "Estaciones de tren", e: "🚆", def: 1, t: t => /^(station|halt)$/.test(t.railway) && !/^(subway|light_rail|funicular|monorail)$/.test(t.station) },
    { id: "bus", g: "Transporte", n: "Estaciones de autobús", e: "🚌", def: 1, t: t => t.amenity === "bus_station" },
    { id: "farmacia", g: "Salud", n: "Farmacias", e: "💊", def: 1, t: t => t.amenity === "pharmacy" },
    { id: "medico", g: "Salud", n: "Hospitales y centros de salud", e: "🏥", def: 1, t: t => /^(hospital|clinic|doctors)$/.test(t.amenity) },
    { id: "dea", g: "Salud", n: "Desfibriladores", e: "❤️", def: 1, t: t => t.emergency === "defibrillator" },
    { id: "lavanderia", g: "Servicios", n: "Lavanderías", e: LAVADORA, def: 1, t: t => t.shop === "laundry" },
    { id: "consigna", g: "Servicios", n: "Consignas de equipaje", e: "🧳", def: 1, t: t => /^(left_luggage|luggage_locker)$/.test(t.amenity) },
    { id: "correos", g: "Servicios", n: "Oficinas de correos", e: "✉️", def: 0, t: t => t.amenity === "post_office" },
    { id: "ayuntamiento", g: "Servicios", n: "Ayuntamientos", e: "🏛️", def: 0, t: t => t.amenity === "townhall" },
    { id: "cajero", g: "Servicios", n: "Cajeros y bancos", e: "🏧", def: 0, t: t => /^(atm|bank)$/.test(t.amenity) },
    { id: "turismo", g: "Servicios", n: "Oficinas de turismo", e: "ℹ️", def: 0, t: t => t.tourism === "information" },
    { id: "policia", g: "Servicios", n: "Policía y Guardia Civil", e: "👮", def: 0, t: t => t.amenity === "police" },
    { id: "puerto", g: "Qué ver", n: "Puertos y collados", e: "🚵", def: 1, t: t => t.mountain_pass === "yes" || (t.natural === "saddle" && !!t.name) },
    // 1.03. Una «atracción» que es un elemento natural va a naturaleza
    { id: "patrimonio", g: "Qué ver", n: "Patrimonio", e: "🏰", def: 0, t: t => t.amenity === "place_of_worship" || /^(museum|gallery|theme_park|artwork)$/.test(t.tourism) || /^(monument|memorial|castle|ruins|archaeological_site)$/.test(t.historic) || (t.tourism === "attraction" && !t.natural && !t.waterway) },
    { id: "naturaleza", g: "Qué ver", n: "Naturaleza y miradores", e: "⛰️", def: 0, t: t => /^(viewpoint|attraction)$/.test(t.tourism) || /^(peak|cave_entrance)$/.test(t.natural) || t.waterway === "waterfall" },
  ];
  // Qué es cada elemento de las categorías que mezclan varias cosas (muchos no tienen nombre). El primero que encaja.
  const TIPOS = [["historic", { castle: "castillo, torre o palacio", monument: "monumento", memorial: "monumento conmemorativo", ruins: "ruinas", archaeological_site: "yacimiento arqueológico" }],
    ["tourism", { museum: "museo", gallery: "galería de arte", artwork: "obra de arte", theme_park: "parque temático", viewpoint: "mirador" }],
    ["natural", { peak: "cima", cave_entrance: "cueva" }], ["waterway", { waterfall: "cascada" }]];
  const CULTO = { christian: "iglesia o ermita", muslim: "mezquita", jewish: "sinagoga" };
  const TIPO_CAT = {
    camping: t => t.tourism === "caravan_site" ? "área de autocaravanas" : "camping",
    cafe: t => ({ cafe: "cafetería", bar: "bar", pub: "pub" })[t.amenity],
    restaurante: t => t.amenity === "fast_food" ? "comida rápida" : "restaurante",
    tienda: t => ({ supermarket: "supermercado", bakery: "panadería", greengrocer: "frutería" })[t.shop] || "tienda",
    aseo: t => t.amenity === "shower" ? "ducha" : "aseo",
    descanso: t => t.tourism === "picnic_site" ? "merendero" : t.highway === "services" ? "área de servicio" : t.highway === "rest_area" ? "área de descanso" : "techado",
    medico: t => ({ hospital: "hospital", clinic: "centro de salud", doctors: "consulta médica" })[t.amenity],
    cajero: t => t.amenity === "bank" ? "banco" : "cajero",
    puerto: t => t.mountain_pass === "yes" ? "puerto de montaña" : "collado",
    fuente: t => t.natural === "spring" ? "manantial" : t.man_made === "water_tap" ? "grifo" : "fuente",
    bano: t => t.natural === "beach" ? "playa" : { swimming_pool: "piscina", water_park: "parque acuático", sports_centre: "centro deportivo con piscina" }[t.leisure] || "zona de baño",
    maquina: t => /bicycle/.test(t.vending) ? "máquina con cámaras o recambios de bici" : /food|sweets|snack|bread|milk|ice_cream/.test(t.vending) ? "máquina de comida" : "máquina de bebidas",
    patrimonio: tipoDe, naturaleza: tipoDe,
  };
  function tipoDe(t) {
    if (t.amenity === "place_of_worship") return CULTO[t.religion] || "lugar de culto";
    for (const [k, v] of TIPOS) if (Object.hasOwn(v, t[k] || "")) return v[t[k]];
    return t.tourism === "attraction" ? "atracción turística" : "";
  }
  // Icono de cada tipo (1.09), si no es el de su categoría. Lo descargado antes de la 1.09 no trae el tipo en todas
  // las categorías: se queda con el icono de la suya. Solo emojis de Unicode 13 o anteriores, por los móviles viejos.
  const ICONOS = {
    "iglesia o ermita": "⛪", "mezquita": "🕌", "sinagoga": "🕍", "lugar de culto": "🛐",
    "monumento": "🗿", "monumento conmemorativo": "🗿", "ruinas": "🏺", "yacimiento arqueológico": "🏺",
    "museo": "🖼️", "galería de arte": "🖼️", "obra de arte": "🎨", "parque temático": "🎡", "atracción turística": "📸",
    "mirador": "🔭", "cueva": "🕳️", "cascada": "🏞️",
    "playa": "🏖️", "parque acuático": "💦", "manantial": "💧",
    "máquina de comida": "🍫", "máquina con cámaras o recambios de bici": "🔩",
    "área de autocaravanas": "🚐", "bar": "🍺", "pub": "🍺", "comida rápida": "🍔", "panadería": "🥖", "frutería": "🍎",
    "ducha": "🚿", "merendero": MESA, "área de servicio": "🛣️", "techado": "☂️",
    "centro de salud": "🩺", "consulta médica": "🩺", "banco": "🏦",
  };
  const icono = s => ICONOS[s.x.tipo] || POR_ID[s.c].e;
  // Categorías añadidas después de la 1.00: lo descargado antes (sin «datos» o con un número menor) no las trae.
  const DATOS = 3, NUEVAS = { patrimonio: 2, naturaleza: 2, puerto: 3, fuente: 3, bano: 3, maquina: 3, aparcabicis: 3, dea: 3, lavanderia: 3, consigna: 3 };
  const nuevasDesde = datos => CATS.filter(c => c.def && (NUEVAS[c.id] || 1) > datos).map(c => c.id);
  const faltan = (datos, elegidas) => CATS.filter(c => elegidas.has(c.id) && (NUEVAS[c.id] || 1) > (datos || 1));
  const POR_ID = Object.fromEntries(CATS.map(c => [c.id, c]));
  const GRUPOS = [...new Set(CATS.map(c => c.g))];

  // Lo que se pide a Overpass: se descarga todo lo de todas las categorías, para poder cambiar la selección sin cobertura.
  const FILTROS = [
    '["amenity"~"^(cafe|bar|pub|restaurant|fast_food|drinking_water|water_point|toilets|shower|shelter|bicycle_repair_station|fuel|bus_station|pharmacy|hospital|clinic|doctors|post_office|townhall|atm|bank|police)$"]',
    '["tourism"~"^(hotel|motel|guest_house|apartment|chalet|hostel|camp_site|caravan_site|alpine_hut|wilderness_hut|picnic_site)$"]',
    '["tourism"="information"]["information"="office"]',
    '["shop"~"^(supermarket|convenience|bakery|greengrocer|general|bicycle|car_repair|motorcycle_repair|tyres)$"]',
    '["railway"~"^(station|halt)$"]',
    '["highway"~"^(rest_area|services)$"]',
    '["man_made"="water_tap"]["drinking_water"!="no"]',
    '["natural"="spring"]["drinking_water"!="no"]',
    '["amenity"="fountain"]["drinking_water"!="no"]',
    '["amenity"="charging_station"]["bicycle"="yes"]',
    '["amenity"="place_of_worship"]',
    '["tourism"~"^(museum|gallery|artwork|attraction|theme_park|viewpoint)$"]',
    '["historic"~"^(monument|castle|ruins|archaeological_site)$"]',
    '["historic"="memorial"]["memorial"!~"^(plaque|blue_plaque|stolperstein)$"]',   // sin las placas: cientos en las ciudades
    '["natural"~"^(peak|cave_entrance)$"]',
    '["waterway"="waterfall"]',
    // 1.04. De las piscinas, solo las que OSM marca como abiertas al público: hay miles de particulares
    '["mountain_pass"="yes"]',
    '["natural"="saddle"]["name"]',
    '["leisure"~"^(swimming_area|bathing_place|water_park)$"]',
    '["natural"="beach"]',
    '["leisure"="swimming_pool"]["access"~"^(yes|public|permissive)$"]',
    '["leisure"="sports_centre"]["sport"~"swimming"]',
    '["shop"="laundry"]',
    '["emergency"="defibrillator"]',
    '["amenity"="vending_machine"]["vending"~"food|drink|water|coffee|sweets|snack|bread|milk|ice_cream|bicycle"]',
    '["amenity"="bicycle_parking"]["access"!~"^(private|no)$"]',
    '["amenity"~"^(left_luggage|luggage_locker)$"]',
  ];

  const conTiempo = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("sin respuesta (cobertura)")), ms))]);

  // zona: "around:R,lat,lon,lat,lon…" (una línea o un punto)
  function consulta(zona) {
    return `[out:json][timeout:120];(${FILTROS.map(f => `nwr${f}(${zona});`).join("")});out center tags qt;`;
  }
  // Normas de convivencia con los servidores públicos (15/12/2026; lo piden sus administradores, y saltárselas trae vetos):
  // tras un 429 no se vuelve a consultar ese servidor en PAUSA_429 ms; los fallos rápidos se reintentan pocas veces
  // (REINTENTOS) y con espera creciente (ESPERAS). Se prueba primero el último servidor que respondió bien.
  const ULTIMO = "heyodin-overpass-ultimo", PAUSAS = "heyodin-overpass-pausas", PAUSA_429 = 30000;
  const REINTENTOS = 3, ESPERAS = [3000, 8000];
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  const nombreServidor = u => { try { return new URL(u).hostname.replace(/^overpass\./, ""); } catch (e) { return u; } };
  function pausar(url) { const p = leerLS(PAUSAS, {}); p[url] = Date.now() + PAUSA_429; localStorage.setItem(PAUSAS, JSON.stringify(p)); }
  const pausadoHasta = url => leerLS(PAUSAS, {})[url] || 0;
  async function ordenados() {           // el propio (si responde) primero; después, el último que respondió bien
    const l = await servidores(), u = leerLS(ULTIMO, ""), cab = l[0] === propio() ? [l[0]] : [];
    const resto = l.slice(cab.length);
    return resto.includes(u) ? [...cab, u, ...resto.filter(x => x !== u)] : l;
  }
  // Prueba un servidor: devuelve los datos, o null si hay que pasar al siguiente (el error queda en est.error)
  async function probar(url, q, est) {
    for (let intento = 0; intento < REINTENTOS; intento++) {
      if (intento) { await dormir(ESPERAS[intento - 1]); est.t0 = Date.now(); }
      const ti = Date.now(), rapido = () => Date.now() - ti < 5000;
      try {
        const r = await conTiempo(fetch(url, { method: "POST", body: new URLSearchParams({ data: q }) }), 150000);
        if (r.status === 429) { pausar(url); est.error = new Error(`${est.srv} está saturado (429)`); return null; }
        if (!r.ok) { est.error = new Error(`OpenStreetMap ha respondido con un error (${r.status})`); if (!rapido()) return null; continue; }
        // algunos servidores responden 200 con un error (veto, base de datos caída, tiempo agotado): se prueba el siguiente
        let j;
        try { j = JSON.parse(await r.text()); } catch (e) { est.error = new Error("OpenStreetMap ha respondido con un error"); if (!rapido()) return null; continue; }
        if (j.error || !Array.isArray(j.elements) || /runtime error/i.test(j.remark || "")) {
          est.error = new Error("OpenStreetMap: " + String(j.error || j.remark || "respuesta no válida").slice(0, 120));
          if (/banned/i.test(j.error || "")) vetar(url);
          if (j.error || !rapido()) return null;    // veto o consulta demasiado larga: al siguiente servidor
          continue;
        }
        return j;
      } catch (e) { est.error = e; if (!rapido()) return null; }
    }
    return null;
  }
  // El propio, sin reintentos: al primer fallo se pasa a los públicos. Mientras calcula se comprueba cada VIGILA ms que
  // sigue ahí (si se sale de casa a mitad de una descarga, la consulta se quedaría colgada hasta agotar el tiempo).
  const VIGILA = 8000;
  async function probarElPropio(url, q, est) {
    const c = new AbortController(), fin = setTimeout(() => c.abort(), 150000);
    const vigila = setInterval(async () => { if (!(await probarPropio(url)).ok) c.abort(); }, VIGILA);
    try {
      const r = await fetch(url, { method: "POST", body: new URLSearchParams({ data: q }), signal: c.signal });
      const j = r.ok ? await r.json() : null;
      if (j && !j.error && Array.isArray(j.elements) && !/runtime error/i.test(j.remark || "")) return j;
    } catch (e) { /* no responde: a los públicos */ }
    finally { clearTimeout(fin); clearInterval(vigila); }
    est.error = new Error("el servidor propio no ha respondido bien");
    propioCaido = Date.now();
    return null;
  }
  // aviso(servidor, segundos): se llama cada segundo mientras se espera, para que la descarga no parezca colgada
  async function overpass(q, aviso = () => {}) {
    const est = { srv: "", t0: Date.now(), error: null };
    const reloj = setInterval(() => aviso(est.srv, Math.round((Date.now() - est.t0) / 1000)), 1000);
    try {
      let pendientes = await ordenados();
      for (let ronda = 0; ronda < 2 && pendientes.length; ronda++) {
        if (ronda) {                // segunda ronda: solo los que estaban en pausa por un 429, cuando acabe la pausa
          est.srv = "esperando a los servidores"; est.t0 = Date.now();
          await dormir(Math.max(0, Math.min(...pendientes.map(pausadoHasta)) - Date.now()) + 500);
        }
        for (const url of pendientes) {
          if (pausadoHasta(url) > Date.now()) continue;
          est.srv = nombreServidor(url); est.t0 = Date.now(); aviso(est.srv, 0);
          const j = await (url === propio() ? probarElPropio : probar)(url, q, est);
          if (j) { localStorage.setItem(ULTIMO, JSON.stringify(url)); return j; }
        }
        pendientes = pendientes.filter(u => pausadoHasta(u) > Date.now());   // los que están en pausa por un 429
      }
      if (pendientes.length) throw new Error("los servidores de OpenStreetMap están saturados; inténtalo dentro de un rato");
    } finally { clearInterval(reloj); }
    throw est.error || new Error("OpenStreetMap no responde: los servidores están saturados; inténtalo dentro de un rato");
  }

  // Elemento de Overpass → servicio compacto. Solo se guardan las etiquetas que se enseñan.
  function compactar(el) {
    const t = el.tags || {}, cat = CATS.find(c => c.t(t));
    if (!cat) return null;
    const la = el.lat ?? (el.center && el.center.lat), lo = el.lon ?? (el.center && el.center.lon);
    if (la == null || lo == null) return null;
    const x = {};
    const pon = (k, ...ks) => { for (const q of ks) if (t[q]) { x[k] = t[q]; return; } };
    pon("tel", "phone", "contact:phone", "contact:mobile", "mobile");
    pon("web", "website", "contact:website", "url");
    pon("mail", "email", "contact:email");
    pon("h", "opening_hours");
    pon("calle", "addr:street"); pon("num", "addr:housenumber"); pon("pob", "addr:city", "addr:town", "addr:village", "addr:place");
    pon("cp", "addr:postcode");
    pon("cocina", "cuisine"); pon("estrellas", "stars"); pon("pago", "fee"); pon("op", "operator"); pon("marca", "brand");
    pon("desc", "description"); pon("silla", "wheelchair"); pon("bici", "service:bicycle:repair");
    const q = TIPO_CAT[cat.id] && TIPO_CAT[cat.id](t);
    if (q) x.tipo = q;
    if ((t.natural === "peak" || cat.id === "puerto") && parseFloat(t.ele) > 0) x.alt = Math.round(parseFloat(t.ele));
    if (cat.id === "dea") pon("lugar", "defibrillator:location");
    if (cat.id === "aparcabicis") pon("plazas", "capacity");
    return { id: el.type[0] + el.id, la: +la.toFixed(6), lo: +lo.toFixed(6), c: cat.id, n: t.name || t.brand || "", x };
  }
  function leer(j, vistos, sal) {
    for (const el of j.elements || []) {
      const s = compactar(el);
      if (s && !vistos.has(s.id)) { vistos.add(s.id); sal.push(s); }
    }
  }

  // A lo largo de un track (pts: [[lat, lon, km, …]] cada 25 m): un punto cada 200 m, en trozos de unos 30 km.
  async function enTrack(pts, franja, progreso) {
    const p = pts.filter((_, i) => i % 8 === 0).concat([pts[pts.length - 1]]);
    const trozos = [];
    for (let k = 0; k < p.length - 1; k += 149) trozos.push(p.slice(k, k + 150));
    const vistos = new Set(), sal = [];
    for (let i = 0; i < trozos.length; i++) {
      const tramo = `tramo ${i + 1} de ${trozos.length}`;
      progreso(`OpenStreetMap: ${tramo}`, i / trozos.length);
      const zona = `around:${franja},` + trozos[i].map(q => `${q[0].toFixed(5)},${q[1].toFixed(5)}`).join(",");
      leer(await overpass(consulta(zona), (s, sg) => progreso(`${s} · ${tramo} · ${sg} s`, i / trozos.length)), vistos, sal);
    }
    return sal;
  }
  async function enCirculo(lat, lon, r, progreso) {
    progreso("OpenStreetMap: servicios de la zona", 0);
    const vistos = new Set(), sal = [];
    leer(await overpass(consulta(`around:${r},${lat.toFixed(5)},${lon.toFixed(5)}`), (s, sg) => progreso(`${s} · ${sg} s`, 0)), vistos, sal);
    return sal;
  }

  // ---------- horarios (opening_hours de OSM): lo más común. Devuelve true (abierto), false (cerrado) o null (no se sabe).
  const DIAS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  const NOMBRE_DIA = { Mo: "lu", Tu: "ma", We: "mi", Th: "ju", Fr: "vi", Sa: "sá", Su: "do", PH: "festivos" };
  function diasDe(txt) {
    const set = new Set();
    for (const parte of txt.split(",")) {
      const m = parte.trim().match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
      if (!m) return null;
      const a = DIAS.indexOf(m[1]), b = m[2] ? DIAS.indexOf(m[2]) : a;
      for (let i = a; ; i = (i + 1) % 7) { set.add(i); if (i === b) break; }
    }
    return set;
  }
  const min = hm => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
  function abierto(oh, fecha) {
    if (!oh) return null;
    // «Mo-Fr 09:00-14:00,Sa 09:00-14:00» (frecuente aunque no sea la norma) = dos reglas
    const s = oh.trim().replace(/,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g, "; ");
    if (s === "24/7") return true;
    const dia = (fecha.getDay() + 6) % 7, ahora = fecha.getHours() * 60 + fecha.getMinutes(), ayer = (dia + 6) % 7;
    let res = null, entiende = false;
    for (let regla of s.split(";")) {
      regla = regla.trim();
      if (!regla || /^PH\b/.test(regla)) continue;
      const m = regla.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)+)?(?:,?\s*PH)?\s*(.*)$/);
      if (!m) return null;
      const dias = m[1] ? diasDe(m[1].replace(/,\s*$/, "")) : new Set([0, 1, 2, 3, 4, 5, 6]);
      if (!dias) return null;
      const horas = m[2].trim();
      if (/^(off|closed)$/i.test(horas)) { entiende = true; if (dias.has(dia)) res = false; continue; }
      if (!horas && m[1]) { entiende = true; if (dias.has(dia)) res = true; continue; }
      const tramos = horas.split(",").map(x => x.trim().match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})\+?$/));
      if (tramos.some(x => !x)) return null;
      entiende = true;
      let hoy = false, tocaHoy = dias.has(dia);
      for (const [, a, b] of tramos) {
        const i = min(a), f = min(b);
        if (f > i) { if (tocaHoy && ahora >= i && ahora < f) hoy = true; }
        else {                                          // pasa de medianoche
          if (tocaHoy && ahora >= i) hoy = true;
          if (dias.has(ayer) && ahora < f) hoy = true;
        }
      }
      if (tocaHoy) res = hoy;
      else if (hoy) res = true;
    }
    return entiende ? (res ?? false) : null;
  }
  // texto legible del horario: «Mo-Fr 08:00-14:00» → «lu-vi 08:00-14:00»
  function horarioTxt(oh) {
    if (!oh) return "";
    if (oh.trim() === "24/7") return "abierto las 24 horas";
    return oh.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, d => NOMBRE_DIA[d]).replace(/\boff\b|\bclosed\b/g, "cerrado").replace(/;\s*/g, " · ");
  }

  function direccion(s) {
    const x = s.x, calle = [x.calle, x.num].filter(Boolean).join(", ");
    return [calle, [x.cp, x.pob].filter(Boolean).join(" ")].filter(Boolean).join(" · ");
  }
  // Google Maps: sin su API (de pago) no se puede saber si el sitio está allí. Se abre una chincheta en las coordenadas
  // de OSM para buscarlo a ojo y, si tiene nombre, una búsqueda por nombre y población.
  const googlePunto = s => `https://www.google.com/maps/search/?api=1&query=${s.la},${s.lo}`;
  function googleNombre(s, pueblo) {
    if (!s.n) return null;
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([s.n, s.x.pob || pueblo].filter(Boolean).join(", "));
  }

  return { CATS, POR_ID, icono, GRUPOS, DATOS, faltan, nuevasDesde, propio, ponerPropio, valePropio, completar, probarPropio, enTrack, enCirculo, abierto, horarioTxt, direccion, googlePunto, googleNombre };
})();
