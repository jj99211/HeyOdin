// HeyOdin: servicios para el viajero (dormir, comer, agua, bici, transporte, salud…) a lo largo de una ruta o alrededor
// de un punto, también sin cobertura. Basada en DragonFly móvil (misma estructura, mapa y lectura de VenB móvil).
// - Rutas: con cobertura descarga de OpenStreetMap los servicios a menos de la distancia elegida del track y los guarda.
//   El mapa de fondo es el que VenB móvil guardó con la ruta (solo se lee); si no está, un mapa básico del IGN en una franja.
// - «Buscar aquí» (sin ruta o fuera del track): servicios en RADIO_LUGAR m y un mapa del IGN con más detalle cerca del
//   punto. Se guardan como «zonas»: como mucho MAX_AREAS y durante CADUCA_DIAS días; nunca se borra la de tu posición.
// - La selección de categorías solo filtra lo que se ve: se descarga todo, para poder cambiarla sin cobertura.
// HeyOdin © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const $ = id => document.getElementById(id);
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const PASO_M = 25;               // track remuestreado
const FRANJAS = [500, 1000, 2000, 5000], FRANJA_DEF = 2000;   // m a cada lado del track
const CERCA_M = 1000;            // «cerca de ti» en una ruta
const DELANTE_KM = 60;           // «por delante» en la ruta
const VEL_DEF = 18;              // km/h para las horas de paso de un GPX
const CACHE_RUTAS = "heyodin-rutas", META = "heyodin-rutas", SEL = "heyodin-categorias";
const SEGURA = "caches" in window;
// imágenes del mapa que guarda VenB móvil (mismas direcciones que su app.js) y el IGN Base que descarga HeyOdin
const TESELAS = [{ url: "https://tms-mapa-raster.ign.es/1.0.0/mapa-raster/{z}/{x}/{y}.jpeg", tms: true },
                 { url: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png", tms: false }];
const IGN_BASE = { url: "https://tms-ign-base.idee.es/1.0.0/IGNBaseTodo/{z}/{x}/{y}.jpeg", tms: true };
TESELAS.push(IGN_BASE);
const urlTesela = (t, z, x, y) => t.url.replace("{z}", z).replace("{x}", x).replace("{y}", t.tms ? (2 ** z - 1 - y) : y);
// rutas de VenB móvil (mismo dominio, /uploads/rutas/app/): solo se leen
const VENB_META = "venb-en-ruta", VENB_DATOS = "venb-rutas-datos";
const VENB_RUTAS = new URL("../rutas/", location.href).href;

// ---------- utilidades
const coma = (v, d = 0) => (+v).toFixed(d).replace(".", ",");
const kmTxt = k => coma(k, k < 100 ? 1 : 0);
const distTxt = m => m < 1000 ? coma(Math.round(m / 10) * 10) + " m" : kmTxt(m / 1000) + " km";
const fecha = s => s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "—";
const hoyISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const hhmm = d => d.toTimeString().slice(0, 5);
const diaHora = d => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${hhmm(d)}`;
const aLocal = d => { const z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
function meta() { try { return JSON.parse(localStorage.getItem(META)) || { rutas: {} }; } catch (e) { return { rutas: {} }; } }
function guardarMeta(m) { localStorage.setItem(META, JSON.stringify(m)); }
const claveDatos = id => new URL("rutas/" + encodeURIComponent(id) + ".json", location.href).href;
function slug(t) { return String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "ruta"; }
function dist(la1, lo1, la2, lo2) {
  const r = Math.PI / 180, a = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}
function interp(xs, ys, x) {
  let lo = 0, hi = xs.length - 1;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[hi]) return ys[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  const f = (x - xs[lo]) / Math.max(xs[hi] - xs[lo], 1e-12);
  return ys[lo] + f * (ys[hi] - ys[lo]);
}
const conTiempo = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("sin respuesta (cobertura)")), ms))]);
const guardarJSON = async (clave, datos) => (await caches.open(CACHE_RUTAS)).put(clave, new Response(JSON.stringify(datos), { headers: { "Content-Type": "application/json" } }));

// ---------- categorías elegidas (localStorage)
function seleccion() {
  try { const s = JSON.parse(localStorage.getItem(SEL)); if (Array.isArray(s)) return new Set(s); } catch (e) {}
  return new Set(OGServ.CATS.filter(c => c.def).map(c => c.id));
}
let ELEGIDAS = seleccion();
function guardarSeleccion() { localStorage.setItem(SEL, JSON.stringify([...ELEGIDAS])); localStorage.setItem(SEL + "-datos", OGServ.DATOS); }
// quien ya tenía su selección guardada: las categorías nuevas que vienen marcadas se le añaden una sola vez
if (localStorage.getItem(SEL)) {
  const v = +localStorage.getItem(SEL + "-datos") || 1;
  if (v < OGServ.DATOS) { OGServ.nuevasDesde(v).forEach(c => ELEGIDAS.add(c)); guardarSeleccion(); }
}
const SIN_HORARIO = new Set(["puerto", "patrimonio", "naturaleza", "fuente", "dea", "aparcabicis"]);   // que falte el horario no dice nada
function pintarCategorias(caja) {
  caja.innerHTML = OGServ.GRUPOS.map(g => `<div class="grupo"><h3>${esc(g)}</h3><div class="chips">${OGServ.CATS.filter(c => c.g === g).map(c =>
    `<label class="chip"><input type="checkbox" data-cat="${c.id}"${ELEGIDAS.has(c.id) ? " checked" : ""}><span>${c.e} ${esc(c.n)}</span></label>`).join("")}</div></div>`).join("")
    + `<p class="botones-cat"><button type="button" class="boton" data-todo="1">Todas</button> <button type="button" class="boton" data-todo="0">Ninguna</button></p>`;
  caja.querySelectorAll("[data-cat]").forEach(i => i.onchange = () => {
    if (i.checked) ELEGIDAS.add(i.dataset.cat); else ELEGIDAS.delete(i.dataset.cat);
    guardarSeleccion(); cambioSeleccion();
  });
  caja.querySelectorAll("[data-todo]").forEach(b => b.onclick = () => {
    ELEGIDAS = new Set(b.dataset.todo === "1" ? OGServ.CATS.map(c => c.id) : []);
    guardarSeleccion(); document.querySelectorAll(".categorias").forEach(pintarCategorias); cambioSeleccion();
  });
}
function cambioSeleccion() {
  $("cat-resumen").textContent = `${ELEGIDAS.size} de ${OGServ.CATS.length}`;
  if (mapa && (Rt || LG)) { pintarServicios(); if (marca && marca.sel) repetirSeleccion(); }
}

// ---------- leer el archivo: GPX o .venb.json de VenB. Devuelve {nombre, pts [[lat, lon, km]], venb, salida}
function leerGPX(texto, archivo) {
  const x = new DOMParser().parseFromString(texto, "application/xml");
  if (x.querySelector("parsererror")) throw new Error("no es un GPX válido");
  let nodos = [...x.getElementsByTagName("trkpt")];
  if (nodos.length < 2) nodos = [...x.getElementsByTagName("rtept")];
  if (nodos.length < 2) throw new Error("el GPX no tiene track");
  const lat = nodos.map(n => +n.getAttribute("lat")), lon = nodos.map(n => +n.getAttribute("lon"));
  const nombre = (x.querySelector("trk > name") || x.querySelector("metadata > name") || x.querySelector("rte > name") || {}).textContent
    || archivo.replace(/\.[^.]+$/, "");
  const d = [0];
  for (let i = 1; i < lat.length; i++) d.push(d[i - 1] + dist(lat[i - 1], lon[i - 1], lat[i], lon[i]));
  return { nombre: nombre.trim(), pts: remuestrear(d, lat, lon), venb: null, salida: null };
}
function remuestrear(d, lat, lon) {
  const total = d[d.length - 1], pts = [];
  for (let s = 0; s < total; s += PASO_M) pts.push(s);
  pts.push(total);
  return pts.map(s => [+interp(d, lat, s).toFixed(6), +interp(d, lon, s).toFixed(6), +(s / 1000).toFixed(4)]);
}
function leerVenB(D) {
  if (!D || !Array.isArray(D.trazo) || D.trazo.length < 2 || !Array.isArray(D.track)) throw new Error("no es un archivo de ruta de VenB");
  const d = D.trazo.map(t => t[2] * 1000);
  const conSalida = !D.ficha && (!D.horario || D.horario.salida !== false) && D.salida;
  // lo justo para calcular las horas de paso como VenB móvil (velocidad por pendiente, fatiga y paradas)
  const venb = { puntos: D.puntos.map(p => ({ km: p.km, km_tramo: p.km_tramo, pendiente: p.pendiente, parada: p.parada, control: p.control, nombre: p.nombre })),
                 velocidades: D.velocidades, parada_defecto: D.parada_defecto, total_km: D.total_km };
  return { nombre: D.nombre || "Ruta de VenB", pts: remuestrear(d, D.trazo.map(t => t[0]), D.trazo.map(t => t[1])), venb, salida: conSalida ? D.salida : null };
}
function leerArchivo(texto, archivo) {
  const t = texto.trimStart();
  return t.startsWith("{") ? leerVenB(JSON.parse(t)) : leerGPX(texto, archivo);
}
// hora de paso por un km: con datos de VenB, como VenB móvil; si no, a la velocidad media elegida. null sin salida.
function horasDePaso(R) {
  if (!R.salida) return null;
  const t0 = new Date(R.salida);
  if (isNaN(t0)) return null;
  if (!R.venb || !R.venb.velocidades) { const v = R.velocidad || VEL_DEF; return km => new Date(t0.getTime() + km / v * 3600e3); }
  const V = R.venb.velocidades, P = R.venb.puntos, total = R.venb.total_km, n = P.length;
  const velBase = p => { const t = V.tramos; for (let i = 0; i < t.length; i++) if (p < t[i][0] || (i === t.length - 1 && p <= t[i][0])) return t[i][1]; return V.resto; };
  const fatiga = f => 1 - Math.min(Math.floor(f / (V.fatiga_cada || 1) + 1e-6) * V.fatiga_pct, V.fatiga_max_pct) / 100;
  let ant = null;
  const res = P.map((p, i) => {
    const r = { km: p.km };
    if (!ant) r.llegada = r.salida = t0;
    else {
      const v = velBase(p.pendiente) * fatiga(p.km / total) * (V.factor || 1);
      r.llegada = new Date(ant.salida.getTime() + p.km_tramo / v * 3600e3);
      const par = p.parada === null ? ((p.control && i < n - 1) ? R.venb.parada_defecto : 0) : p.parada;
      r.salida = new Date(r.llegada.getTime() + (par || 0) * 60e3);
    }
    ant = r; return r;
  });
  return km => {
    let i = 1; while (i < res.length - 1 && res[i].km < km) i++;
    const a = res[i - 1], b = res[i], f = Math.max(0, Math.min(1, (km - a.km) / Math.max(b.km - a.km, 1e-9)));
    return new Date(a.salida.getTime() + f * (b.llegada - a.salida));
  };
}

// ---------- servicios respecto al track: km del punto más cercano y desvío (en línea recta). Rejilla para ir rápido.
function rejilla(pts, celda) {
  const g = new Map();
  pts.forEach((p, i) => { const k = Math.floor(p[0] / celda) + ":" + Math.floor(p[1] / celda); if (!g.has(k)) g.set(k, []); g.get(k).push(i); });
  return { g, celda };
}
function cercanoEnRejilla(R, pts, lat, lon) {
  const { g, celda } = R, a = Math.floor(lat / celda), b = Math.floor(lon / celda);
  const k = Math.cos(lat * Math.PI / 180) * 111320, kl = 110540;
  let mejor = -1, dmin = Infinity;
  for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) {
    for (const n of g.get(i + ":" + j) || []) {
      const p = pts[n], d = ((p[0] - lat) * kl) ** 2 + ((p[1] - lon) * k) ** 2;
      if (d < dmin) { dmin = d; mejor = n; }
    }
  }
  return mejor < 0 ? null : { i: mejor, d: Math.sqrt(dmin) };
}
function situarServicios(R) {
  const celda = Math.max(R.franja, 500) / 80000;          // en grados, algo más que la franja
  R.rej = rejilla(R.pts, celda);
  for (const s of R.serv) {
    const c = cercanoEnRejilla(R.rej, R.pts, s.la, s.lo);
    s.km = c ? R.pts[c.i][2] : null; s.desvio = c ? c.d : null;
  }
}
function masCercano(lat, lon) {
  const c = Rt.rej ? cercanoEnRejilla(Rt.rej, Rt.pts, lat, lon) : null;
  if (c) return c;
  const k = Math.cos(lat * Math.PI / 180) * 111320, kl = 110540;
  let mejor = 0, dmin = Infinity;
  Rt.pts.forEach((p, i) => { const d = ((p[0] - lat) * kl) ** 2 + ((p[1] - lon) * k) ** 2; if (d < dmin) { dmin = d; mejor = i; } });
  return { i: mejor, d: Math.sqrt(dmin) };
}

// ---------- lista de rutas
async function pintarLista() {
  const m = meta(), ids = Object.keys(m.rutas).sort((a, b) => (m.rutas[b].guardada || 0) - (m.rutas[a].guardada || 0));
  const el = $("lista");
  if (!SEGURA) {
    $("aviso-lista").hidden = false;
    $("aviso-lista").textContent = "Este navegador no deja guardar datos aquí: abre la aplicación desde https://www.vivirenbici.es/uploads/heyodin/";
  }
  pintarVenB(m);
  pintarLugarGuardado(m);
  $("cuenta-rutas").textContent = ids.length ? `(${ids.length})` : "";
  if (!ids.length) { el.innerHTML = '<p class="vacio">Todavía no hay rutas guardadas.</p>'; return; }
  el.innerHTML = ids.map(id => {
    const r = m.rutas[id], viejos = r.consultado && (Date.now() - new Date(r.consultado)) > 30 * 864e5;
    return `<div class="ruta"><h3>${esc(r.nombre)}</h3>
      <div class="estado">${kmTxt(r.km)} km · ${r.n} servicios a menos de ${distTxt(r.franja)} · del ${fecha((r.consultado || "").slice(0, 10))}${viejos ? " (antiguos: actualízalos con cobertura)" : ""}${r.salida ? ` · salida ${fecha(r.salida.slice(0, 10))} ${r.salida.slice(11, 16)}` : ""}</div>
      <div class="botones"><button type="button" class="boton principal" data-abrir="${esc(id)}">Abrir</button>
        <button type="button" class="boton peligro" data-borrar="${esc(id)}">Borrar</button></div></div>`;
  }).join("");
  el.querySelectorAll("[data-abrir]").forEach(b => b.onclick = () => abrirRuta(b.dataset.abrir));
  el.querySelectorAll("[data-borrar]").forEach(b => b.onclick = () => borrarRuta(b.dataset.borrar));
}
async function borrarRuta(id) {
  const m = meta();
  if (!confirm(`¿Borrar «${m.rutas[id] ? m.rutas[id].nombre : id}» del móvil?`)) return;
  try { await (await caches.open(CACHE_RUTAS)).delete(claveDatos(id)); await TiempoRuta.borrar(id); await caches.delete(CACHE_MAPA_RUTA + id); } catch (e) {}
  delete m.rutas[id]; guardarMeta(m); pintarLista();
}

// ---------- rutas de VenB móvil (solo lectura)
function rutasVenB() {
  let m;
  try { m = JSON.parse(localStorage.getItem(VENB_META)) || {}; } catch (e) { return []; }
  return Object.entries(m.rutas || {}).map(([id, r]) => {
    const t = r.salida ? new Date(r.salida) : null;
    return { id, nombre: r.nombre || id, km: r.km, guardada: r.guardada || 0, salida: t && !isNaN(t) ? aLocal(t) : null,
             clave: r.datos || VENB_RUTAS + encodeURIComponent(id) + "/ruta.json" };
  }).sort((a, b) => b.guardada - a.guardada);
}
function pintarVenB(m) {
  const rs = SEGURA ? rutasVenB() : [], caja = $("venb");
  caja.hidden = !rs.length;
  if (!rs.length) return;
  $("cuenta-venb").textContent = `(${rs.length})`;
  const ya = new Set(Object.values(m.rutas).map(r => r.venb).filter(Boolean));
  $("lista-venb").innerHTML = rs.map((r, i) => `<div class="ruta venb"><h3>${esc(r.nombre)}</h3>
    <div class="estado">${r.km ? kmTxt(r.km) + " km" : ""}${r.salida ? ` · salida ${fecha(r.salida.slice(0, 10))} ${r.salida.slice(11, 16)}` : ""}${ya.has(r.id) ? " · ya está en HeyOdin" : ""}</div>
    <div class="botones"><button type="button" class="boton${ya.has(r.id) ? "" : " principal"}" data-venb="${i}">${ya.has(r.id) ? "Añadir otra vez" : "Añadir"}</button></div></div>`).join("");
  $("lista-venb").querySelectorAll("[data-venb]").forEach(b => b.onclick = () => desdeVenB(rs[+b.dataset.venb]));
}
async function desdeVenB(x) {
  let r = null;
  try { r = await caches.match(x.clave, { cacheName: VENB_DATOS }); } catch (e) {}     // match no crea la caché: nada se escribe
  if (!r) { alert(`Los datos de «${x.nombre}» ya no están en VenB móvil. Ábrela allí o añade su archivo.`); return; }
  try { nueva = leerVenB(await r.json()); }
  catch (e) { alert(`«${x.nombre}» no se puede leer: ${e.message}.`); return; }
  if (x.salida) nueva.salida = x.salida;
  nueva.venb_id = x.id;
  abrirDialogo();
}

// ---------- añadir una ruta
let nueva = null;
$("archivo").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  try { nueva = leerArchivo(await f.text(), f.name); }
  catch (err) { alert(`«${f.name}» no se puede abrir: ${err.message}. Elige un GPX o el archivo .venb.json de VenB.`); return; }
  abrirDialogo();
};
function abrirDialogo() {
  const km = nueva.pts[nueva.pts.length - 1][2];
  $("nueva-info").textContent = `${kmTxt(km)} km` + (nueva.venb ? " · ruta de VenB: las horas de paso se calculan como en VenB móvil" : "");
  $("nueva-nombre").value = nueva.nombre;
  $("nueva-franja").value = String(FRANJA_DEF);
  $("nueva-salida").value = nueva.salida ? nueva.salida.slice(0, 16) : "";
  $("nueva-vel-caja").hidden = !!nueva.venb;
  $("nueva-vel").value = VEL_DEF;
  $("nueva-estado").textContent = navigator.onLine ? "" : "Sin conexión: hace falta cobertura para descargar los servicios.";
  $("nueva-barra").hidden = true; $("nueva-guardar").disabled = false;
  $("dlg-nueva").showModal();
}
$("nueva-cancelar").onclick = () => { nueva = null; $("dlg-nueva").close(); };
$("nueva-guardar").onclick = async () => {
  if (!nueva) return;
  const nombre = $("nueva-nombre").value.trim() || nueva.nombre;
  const id = slug(nombre) + "-" + Date.now().toString(36);
  Object.assign(nueva, { nombre, franja: +$("nueva-franja").value || FRANJA_DEF, salida: $("nueva-salida").value || null,
                         velocidad: Math.max(3, +$("nueva-vel").value || VEL_DEF) });
  const ok = await guardarRuta(id, nueva, $("nueva-estado"), $("nueva-barra"), $("nueva-guardar"));
  if (!ok) return;
  $("dlg-nueva").close(); nueva = null;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  await pintarLista(); abrirRuta(id);
};
// Mantiene la pantalla encendida durante una descarga (si se apaga, Android puede cortarla). Devuelve con qué soltarla.
async function pantallaEncendida() {
  try { const w = await navigator.wakeLock.request("screen"); return () => w.release().catch(() => {}); } catch (e) { return () => {}; }
}
async function guardarRuta(id, R, estado, barra, boton) {
  boton.disabled = true; barra.hidden = false; barra.value = 0;
  const soltar = await pantallaEncendida();
  try {
    const serv = await OGServ.enTrack(R.pts, R.franja, (txt, f) => { estado.textContent = txt + "…"; barra.value = f * 85; });
    let mapaTxt = "";
    if (!(await tieneMapaVenB(R.pts))) {
      const ts = teselasRuta(R.pts);
      await bajarTeselas(ts, f => { estado.textContent = `Mapa básico del IGN (${ts.length} imágenes)…`; barra.value = 85 + f * 15; }, CACHE_MAPA_RUTA + id);
      mapaTxt = " Mapa básico del IGN descargado (la ruta no está en VenB móvil).";
    }
    const consultado = new Date().toISOString();
    await guardarJSON(claveDatos(id), { version: 1, nombre: R.nombre, pts: R.pts, venb: R.venb, salida: R.salida, velocidad: R.velocidad,
                                        franja: R.franja, serv, datos: OGServ.DATOS, consultado });
    const m = meta();
    m.rutas[id] = { nombre: R.nombre, km: R.pts[R.pts.length - 1][2], franja: R.franja, n: serv.length, salida: R.salida, consultado,
                    guardada: (m.rutas[id] && m.rutas[id].guardada) || Date.now(), venb: R.venb_id || (m.rutas[id] && m.rutas[id].venb) || null };
    guardarMeta(m);
    barra.value = 100;
    estado.textContent = `Guardada: ${serv.length} servicios.` + mapaTxt;
    return true;
  } catch (e) {
    estado.textContent = `No se han podido descargar los servicios (${e.message}). Comprueba la cobertura e inténtalo de nuevo.`;
    boton.disabled = false;
    return false;
  } finally { soltar(); }
}

// ---------- fondo: imágenes guardadas en el móvil (VenB móvil o las de HeyOdin). Si falta el nivel pedido, se amplía
// uno guardado de menos detalle (hasta 4 niveles). Con cobertura, lo que falte se pide a internet (sin guardarlo).
// Un solo estilo por pantalla (ESTILO): el IGN Base en «Buscar aquí» y, en una ruta, el de su mapa guardado. Los otros
// estilos guardados solo se usan sin cobertura, para no dejar huecos.
let ESTILO = IGN_BASE;
const Z_MAX_RED = 17;                        // más allá, estos mapas no tienen imágenes: se amplían las de este nivel
const recorte = (z, x, y, d) => ({ d, ox: x - ((x >> d) << d), oy: y - ((y >> d) << d) });
async function buscarTesela(z, x, y, estilos, hasta = 4) {
  for (let d = 0; d <= hasta && z - d >= 0; d++)
    for (const t of estilos) {
      try {
        const r = await caches.match(urlTesela(t, z - d, x >> d, y >> d));
        if (r) return { url: URL.createObjectURL(await r.blob()), ...recorte(z, x, y, d) };
      } catch (e) { return null; }
    }
  return null;
}
function ponerTesela(el, t, img = new Image()) {
  const s = 256 * 2 ** t.d;
  if (t.url) img.src = t.url;
  img.width = s; img.height = s; img.alt = "";
  img.style.left = -t.ox * 256 + "px"; img.style.top = -t.oy * 256 + "px";
  for (const v of el.querySelectorAll("img")) soltarImagen(v);
  el.replaceChildren(img); el.dataset.ok = "1";
}
const soltarImagen = i => { if (i.src.startsWith("blob:")) URL.revokeObjectURL(i.src); };
// la de internet, encima de lo guardado cuando llega; devuelve si ha llegado
function teselaDeRed(el, estilo, c) {
  return new Promise(fin => {
    const d = Math.max(0, c.z - Z_MAX_RED), img = new Image();
    el.pendiente = img;
    img.onload = () => { el.pendiente = null; ponerTesela(el, recorte(c.z, c.x, c.y, d), img); fin(true); };
    img.onerror = () => { el.pendiente = null; fin(false); };
    img.src = urlTesela(estilo, c.z - d, c.x >> d, c.y >> d);
  });
}
const Fondo = L.GridLayer.extend({
  // el redraw() de Leaflet no redondea el zoom: con zoomSnap 0.25 pedía imágenes de un nivel que no existe (10,5). Igual en DragonFly
  redraw() {
    if (!this._map) return this;
    this._removeAllTiles();
    const z = this._clampZoom(Math.round(this._map.getZoom()));
    if (z !== this._tileZoom) { this._tileZoom = z; this._updateLevels(); }
    this._update();
    return this;
  },
  createTile(c, hecho) {
    const el = document.createElement("div"), estilo = ESTILO;
    el.className = "tesela"; el.dataset.ok = "0";
    (async () => {
      let t = SEGURA ? await buscarTesela(c.z, c.x, c.y, [estilo]) : null;
      const exacta = t && t.d <= Math.max(0, c.z - Z_MAX_RED), red = !exacta && navigator.onLine && c.z >= 0;
      if (!t && !red && SEGURA) t = await buscarTesela(c.z, c.x, c.y, TESELAS);
      if (t) ponerTesela(el, t);
      hecho(null, el);
      if (!red || el.fuera) return;
      const llega = await teselaDeRed(el, estilo, c);
      if (!llega && !t && SEGURA && !el.fuera) {        // sin red de verdad: otro estilo guardado, si lo hay
        const o = await buscarTesela(c.z, c.x, c.y, TESELAS);
        if (o) ponerTesela(el, o);
      }
      revisarFondo();
    })();
    return el;
  },
});
function revisarFondo() {
  const ts = [...document.querySelectorAll("#mapa .tesela")];
  $("aviso-mapa").hidden = ts.length > 0 && ts.some(t => t.dataset.ok === "1");
}

// ---------- mapa base (espana.json, el de DragonFly móvil): tierra, provincias, ríos, autovías y poblaciones
let BASE = null, capaRotulos = null;
const ZOOM_ROTULO = [0, 5, 8, 10, 11.5];
const ll = c => c.map(([x, y]) => [y, x]);
async function mapaBase() {
  try { BASE = await (await fetch("espana.json")).json(); } catch (e) { return; }
  const r = L.canvas({ pane: "base", padding: 0.3 }), o = { renderer: r, interactive: false };
  L.polygon(BASE.vecinos.map(p => p.map(ll)), { ...o, stroke: true, color: "#c9c4b6", weight: 1, fillColor: "#e7e3d8", fillOpacity: 1 }).addTo(mapa);
  L.polygon(BASE.espana.map(p => p.map(ll)), { ...o, stroke: true, color: "#8a9aa3", weight: 1.2, fillColor: "#f7f5ee", fillOpacity: 1 }).addTo(mapa);
  L.polyline(BASE.provincias.map(ll), { ...o, color: "#a39a8a", weight: 1, dashArray: "4 3" }).addTo(mapa);
  L.polyline(BASE.rios.map(ll), { ...o, color: "#86b6d6", weight: 1.3 }).addTo(mapa);
  L.polyline(BASE.vias.map(ll), { ...o, color: "#d9a066", weight: 1.6 }).addTo(mapa);
  capaRotulos = L.layerGroup().addTo(mapa);
  mapa.on("zoomend moveend", rotular); rotular();
}
function rotular() {
  if (!BASE || !capaRotulos) return;
  capaRotulos.clearLayers();
  const z = mapa.getZoom(), b = mapa.getBounds().pad(0.1);
  let n = 0;
  for (const [x, y, nom, rango] of BASE.pueblos) {
    if (z < ZOOM_ROTULO[rango] || !b.contains([y, x])) continue;
    L.marker([y, x], { pane: "base-rotulos", interactive: false, keyboard: false,
      icon: L.divIcon({ className: "pueblo r" + rango, html: `<i></i><span>${esc(nom)}</span>`, iconSize: [8, 8], iconAnchor: [4, 4] }) }).addTo(capaRotulos);
    if (++n >= 250) break;
  }
}
function puebloCercano(lat, lon) {         // para el enlace a Google Maps cuando OSM no trae la población
  if (!BASE) return "";
  let mejor = "", dmin = 15000;
  for (const [x, y, nom] of BASE.pueblos) { const d = dist(lat, lon, y, x); if (d < dmin) { dmin = d; mejor = nom; } }
  return mejor;
}

// ---------- mapa y pantalla del mapa (ruta o «Buscar aquí»)
let mapa = null, fondo = null, capaServ = null, capaTrack = null, marca = null, Rt = null, rutaId = null, paso = null;
let MODO = "ruta", SERV = [], ultimaPos = null;           // SERV: los servicios de la ruta o de las zonas guardadas
const AVISO_MAPA = "Sin cobertura, y el mapa de esta zona no está guardado";
function prepararMapa() {
  if (mapa) return;
  mapa = L.map("mapa", { zoomSnap: 0.25, maxZoom: 19, tap: false });     // pellizcar para ampliar: touchZoom de Leaflet
  mapa.createPane("base").style.zIndex = 150;
  mapa.createPane("base-rotulos").style.zIndex = 160;
  mapaBase();
  fondo = new Fondo({ maxZoom: 19, attribution: "Mapa © IGN / OpenTopoMap · Servicios © colaboradores de OpenStreetMap" }).addTo(mapa);
  fondo.on("load", revisarFondo);
  fondo.on("tileunload", e => {
    e.tile.fuera = true;
    if (e.tile.pendiente) { e.tile.pendiente.onload = e.tile.pendiente.onerror = null; e.tile.pendiente.src = ""; }
    for (const i of e.tile.querySelectorAll("img")) soltarImagen(i);
  });
  capaTrack = L.layerGroup().addTo(mapa); capaServ = L.layerGroup().addTo(mapa);
  mapa.on("click", e => MODO === "lugar" ? puntoLugar(e.latlng.lat, e.latlng.lng, "mapa") : seleccionar(e.latlng.lat, e.latlng.lng, "mapa"));
  mapa.on("moveend", pintarServicios);
}
function mostrarPantalla(titulo) {
  TiempoRuta.cerrar(); $("ver-tiempo").hidden = MODO === "lugar";
  $("pantalla-lista").hidden = true; $("pantalla-ruta").hidden = false; document.body.classList.add("en-ruta");
  $("ruta-nombre").textContent = titulo; $("resultado").hidden = true;
  $("actualizar").hidden = MODO === "lugar";
  $("aviso-mapa").textContent = AVISO_MAPA;
  $("pista").textContent = MODO === "lugar" ? "Pulsa «Estoy aquí», toca un sitio del mapa o un servicio. Fuera de los círculos se descarga la zona." : "Pulsa «Estoy aquí», toca un sitio del mapa o un servicio.";
  $("centrar").hidden = !ultimaPos;
}
// servicios visibles: los de las categorías elegidas dentro de la vista (con poco zoom, puntos pequeños). Como mucho
// MAX_VISIBLES: si hay más, se reparten por toda la pantalla (Overpass los da ordenados por zonas y, cogiendo los
// primeros, se llenaba una esquina y el resto quedaba vacío) y se avisa de que hay que ampliar.
const MAX_VISIBLES = 400, CASILLA = 48;      // CASILLA: lado, en píxeles, de la cuadrícula del reparto
function repartir(lista, z) {
  if (lista.length <= MAX_VISIBLES) return lista;
  const casillas = new Map();
  for (const s of lista) {
    const p = mapa.project([s.la, s.lo], z), k = Math.floor(p.x / CASILLA) + "," + Math.floor(p.y / CASILLA);
    if (casillas.has(k)) casillas.get(k).push(s); else casillas.set(k, [s]);
  }
  // una vuelta tras otra, uno de cada casilla; si no caben todas las casillas en una vuelta, salteadas
  const sal = [], cs = [...casillas.values()];
  for (let v = 0; sal.length < MAX_VISIBLES; v++) {
    const vuelta = cs.filter(c => c.length > v), libres = MAX_VISIBLES - sal.length, paso = Math.max(1, vuelta.length / libres);
    for (let i = 0; i < vuelta.length && sal.length < MAX_VISIBLES; i += paso) sal.push(vuelta[Math.floor(i)][v]);
  }
  return sal;
}
function pintarServicios() {
  if (!capaServ) return;
  capaServ.clearLayers();
  if (TiempoRuta.activo()) { $("aviso-tope").hidden = true; return; }      // con el tiempo a la vista, sin servicios
  const vista = mapa.getBounds(), b = vista.pad(0.15), z = mapa.getZoom(), chico = z < 13;
  const todos = SERV.filter(s => ELEGIDAS.has(s.c) && b.contains([s.la, s.lo])), ver = repartir(todos, z);
  for (const s of ver) {
    const m = chico
      ? L.circleMarker([s.la, s.lo], { radius: 5, color: "#fff", weight: 1, fillColor: "#8a4b14", fillOpacity: .9, bubblingMouseEvents: false })
      : L.marker([s.la, s.lo], { icon: L.divIcon({ className: "serv", html: `<span>${OGServ.icono(s)}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] }), keyboard: false });
    m.on("click", ev => { L.DomEvent.stopPropagation(ev); ficha(s); });
    m.addTo(capaServ);
  }
  const en = l => l.filter(s => vista.contains([s.la, s.lo])).length;
  $("aviso-tope").hidden = ver.length === todos.length;
  if (ver.length < todos.length) $("aviso-tope").textContent = `Se ven ${en(ver)} de ${en(todos)} servicios: amplía el mapa para verlos todos`;
}
async function abrirRuta(id, apilar = true) {
  let r = null;
  try { r = await (await caches.open(CACHE_RUTAS)).match(claveDatos(id)); } catch (e) {}
  if (!r) { alert("Los datos de esta ruta ya no están en el móvil (el navegador los ha borrado). Vuelve a añadirla."); const m = meta(); delete m.rutas[id]; guardarMeta(m); pintarLista(); return; }
  const R = await r.json(), estilo = await estiloRuta(R.pts);
  Rt = R; rutaId = id; MODO = "ruta"; LG = null;
  ponerEstilo(estilo);
  situarServicios(Rt); SERV = Rt.serv;
  paso = horasDePaso(Rt);
  if (apilar) history.pushState({ ruta: id }, "", "#" + encodeURIComponent(id));
  mostrarPantalla(Rt.nombre);
  datosRuta();
  prepararMapa();
  if (marca) { mapa.removeLayer(marca); marca = null; }
  const caja = L.latLngBounds(Rt.pts.map(p => [p[0], p[1]]));
  mapa.fitBounds(caja, { padding: [20, 20] });
  dibujarTrack();
  setTimeout(() => { mapa.invalidateSize(); mapa.fitBounds(caja, { padding: [20, 20] }); }, 50);
}
function datosRuta() {
  const km = Rt.pts[Rt.pts.length - 1][2];
  $("ruta-datos").textContent = `${kmTxt(km)} km · ${Rt.serv.length} servicios a menos de ${distTxt(Rt.franja)}` + (Rt.salida ? ` · salida ${diaHora(new Date(Rt.salida))}` : "");
}
function dibujarTrack() {
  capaTrack.clearLayers();
  const P = Rt.pts.map(p => [p[0], p[1]]);
  L.polyline(P, { color: "#fff", weight: 8, opacity: .9, interactive: false }).addTo(capaTrack);
  L.polyline(P, { color: "#d9480f", weight: 4.5, interactive: false }).addTo(capaTrack);
  L.circleMarker(P[0], { radius: 6, color: "#fff", weight: 2, fillColor: "#111", fillOpacity: 1, interactive: false })
    .bindTooltip("Salida", { permanent: true, direction: "right", offset: [8, 0] }).addTo(capaTrack);
  pintarServicios();
}
function ponerMarca(lat, lon, origen, prec) {
  if (marca) mapa.removeLayer(marca);
  marca = L.marker([lat, lon], { icon: L.divIcon({ className: origen === "gps" ? "yo" : "elegido", iconSize: [20, 20] }), interactive: false, zIndexOffset: 2000 }).addTo(mapa);
  marca.sel = { lat, lon, origen, prec };
}
function repetirSeleccion() {
  const s = marca.sel;
  if (MODO === "lugar") puntoLugar(s.lat, s.lon, s.origen, s.prec, true); else seleccionar(s.lat, s.lon, s.origen, s.prec, true);
}

// ---------- ficha de un servicio
function nombreServ(s) {                   // sin nombre en OSM: qué es («Mirador») o su categoría
  const t = s.x.tipo;
  return s.n || (t ? t[0].toUpperCase() + t.slice(1) : OGServ.POR_ID[s.c].n);
}
function estadoHorario(s, cuando) {
  const a = OGServ.abierto(s.x.h, cuando);
  return a === true ? '<span class="abierto">abierto</span>' : a === false ? '<span class="cerrado">cerrado</span>' : "";
}
function ficha(s) {
  const cat = OGServ.POR_ID[s.c], x = s.x, ahora = new Date();
  let desde = null;
  if (marca && marca.sel) desde = marca.sel;
  else if (ultimaPos) desde = { lat: ultimaPos.lat, lon: ultimaPos.lon, origen: "gps" };
  let h = `<div class="ficha-cab"><span class="ficha-emoji">${OGServ.icono(s)}</span><div><b>${esc(nombreServ(s))}</b><small>${esc(cat.n)}${x.tipo ? " · " + esc(x.tipo) : ""}${x.marca && x.marca !== s.n ? " · " + esc(x.marca) : ""}</small></div></div><ul class="ficha">`;
  if (x.h) {
    const est = estadoHorario(s, ahora);
    h += `<li>🕒 ${esc(OGServ.horarioTxt(x.h))}${est ? ` · ahora ${est}` : ""}`;
    if (MODO === "ruta" && paso && s.km != null) { const t = paso(s.km), e2 = estadoHorario(s, t); if (e2) h += `<br>al pasar (${diaHora(t)} h): ${e2}`; }
    h += "</li>";
  } else if (!SIN_HORARIO.has(s.c)) h += `<li>🕒 Sin horario en OpenStreetMap</li>`;
  if (s.c === "fuente") h += `<li>⚠️ <b>OpenStreetMap no dice si el agua es potable.</b> Busca un cartel o pregunta antes de beber.</li>`;
  if (x.lugar) h += `<li>📍 ${esc(x.lugar)}</li>`;
  if (x.alt) h += `<li>⛰️ ${x.alt} m de altitud</li>`;
  const dir = OGServ.direccion(s);
  if (dir) h += `<li>📮 ${esc(dir)}</li>`;
  if (desde) h += `<li>📏 A ${distTxt(dist(desde.lat, desde.lon, s.la, s.lo))} en línea recta de ${desde.origen === "gps" ? "tu posición" : "el punto elegido"}</li>`;
  if (MODO === "ruta" && s.km != null) h += `<li>🚲 Km <b>${kmTxt(s.km)}</b> de la ruta, a ${distTxt(s.desvio)} del track${paso ? ` · paso previsto ${diaHora(paso(s.km))} h` : ""}</li>`;
  if (x.tel) h += `<li>📞 ${x.tel.split(/\s*;\s*/).map(t => `<a href="tel:${esc(t.replace(/\s+/g, ""))}">${esc(t)}</a>`).join(" · ")}</li>`;
  if (x.web) h += `<li>🌐 <a href="${esc(/^https?:/.test(x.web) ? x.web : "https://" + x.web)}" target="_blank" rel="noopener">${esc(x.web.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a></li>`;
  if (x.mail) h += `<li>✉️ <a href="mailto:${esc(x.mail)}">${esc(x.mail)}</a></li>`;
  const mas = [x.plazas && x.plazas + (x.plazas === "1" ? " plaza" : " plazas"), x.cocina && "cocina: " + x.cocina.replace(/;/g, ", "), x.estrellas && x.estrellas + " estrellas", x.pago === "yes" ? "de pago" : x.pago === "no" ? "gratuito" : "",
               x.op && x.op !== s.n ? "gestiona: " + x.op : "", x.silla === "yes" ? "accesible en silla de ruedas" : "", x.desc].filter(Boolean);
  if (mas.length) h += `<li>ℹ️ ${esc(mas.join(" · "))}</li>`;
  h += `</ul><p class="botones-ficha">
    <a class="boton principal" href="${OGServ.googlePunto(s)}" target="_blank" rel="noopener">Ver en Google Maps</a>
    ${OGServ.googleNombre(s, puebloCercano(s.la, s.lo)) ? `<a class="boton" href="${esc(OGServ.googleNombre(s, puebloCercano(s.la, s.lo)))}" target="_blank" rel="noopener">Buscar por nombre</a>` : ""}
    <a class="boton" href="https://www.openstreetmap.org/${{ n: "node", w: "way", r: "relation" }[s.id[0]]}/${s.id.slice(1)}" target="_blank" rel="noopener">OpenStreetMap</a></p>
    <p class="aviso-google">«Ver en Google Maps» abre una chincheta en el sitio donde OpenStreetMap sitúa este servicio. Puede que no aparezca en Google Maps o que esté con otro nombre: búscalo a ojo alrededor de la chincheta.</p>
    <p class="legal">Datos de OpenStreetMap: pueden faltar servicios o estar desactualizados.</p>`;
  $("resultado-cuerpo").innerHTML = h;
  $("resultado").hidden = false; $("resultado").scrollTop = 0;
}

// línea de un servicio en las listas (al tocarla se abre su ficha)
function lineaServ(s, extra) {
  return `<li><button type="button" class="linea" data-s="${esc(s.id)}"><span class="ico">${OGServ.icono(s)}</span><span class="txt"><b>${esc(nombreServ(s))}</b> ${extra}${s.x.h ? " " + estadoHorario(s, new Date()) : ""}</span></button></li>`;
}
function activarLineas(lista) {
  const por = new Map(lista.map(s => [s.id, s]));
  $("resultado-cuerpo").querySelectorAll("[data-s]").forEach(b => b.onclick = () => {
    const s = por.get(b.dataset.s);
    mapa.setView([s.la, s.lo], Math.max(mapa.getZoom() || 0, 15)); ficha(s);
  });
}
function cercaDe(lat, lon, radio) {
  return SERV.filter(s => ELEGIDAS.has(s.c)).map(s => ({ s, d: dist(lat, lon, s.la, s.lo) })).filter(o => o.d <= radio).sort((a, b) => a.d - b.d);
}
function sinCategorias() { return ELEGIDAS.size ? "" : `<p class="aviso">No hay ninguna categoría elegida: pulsa ☰ para elegir qué buscar.</p>`; }

// categorías elegidas que no existían cuando se descargaron los datos
function avisoAntiguo(datos, como) {
  const f = OGServ.faltan(datos, ELEGIDAS);
  return f.length ? `<p class="aviso">Lo guardado aquí es de una versión anterior y no incluye ${f.length > 3 ? `${f.length} de las categorías elegidas (${f.map(c => c.e).join(" ")})` : f.map(c => `«${esc(c.n)}»`).join(" ni ")}. ${como}</p>` : "";
}

// ---------- en una ruta: punto (posición o toque)
function seleccionar(lat, lon, origen, prec, quieto) {
  if (!Rt) return;
  ponerMarca(lat, lon, origen, prec);
  if (!quieto && origen === "gps") mapa.setView([lat, lon], Math.max(mapa.getZoom() || 0, 14));
  if (TiempoRuta.activo()) { TiempoRuta.punto(lat, lon, origen); return; }
  const c = masCercano(lat, lon), p = Rt.pts[c.i];
  if (c.d > Rt.franja) { pintarFuera(c, p, origen, prec); return; }
  let s = `<p class="dato">${origen === "gps" ? "📍 Tu posición" : "Punto elegido en el mapa"}${prec ? ` (±${coma(prec)} m)` : ""} · km <b>${kmTxt(p[2])}</b> de la ruta${c.d > 30 ? ` (a ${distTxt(c.d)} del track)` : ""}${paso ? ` · paso previsto ${diaHora(paso(p[2]))} h` : ""}</p>`;
  s += sinCategorias() + avisoAntiguo(Rt.datos, "Con cobertura, pulsa «↻ Servicios».");
  // por delante: el siguiente de cada categoría elegida y, después, todos en orden de km
  const delante = SERV.filter(x => ELEGIDAS.has(x.c) && x.km != null && x.km >= p[2] - 0.05 && x.km - p[2] <= DELANTE_KM).sort((a, b) => a.km - b.km);
  const sig = [], vistos = new Set();
  for (const x of delante) if (!vistos.has(x.c)) { vistos.add(x.c); sig.push(x); }
  const extraRuta = x => `<span class="dato">km ${kmTxt(x.km)} (+${kmTxt(Math.max(0, x.km - p[2]))}) · a ${distTxt(x.desvio)} del track${paso ? ` · ${hhmm(paso(x.km))} h` : ""}</span>`;
  if (sig.length) s += `<h4>El siguiente de cada tipo</h4><ul class="lista-serv">${sig.map(x => lineaServ(x, extraRuta(x))).join("")}</ul>`;
  const cerca = cercaDe(lat, lon, CERCA_M);
  if (cerca.length) s += `<h4>A menos de ${distTxt(CERCA_M)}</h4><ul class="lista-serv">${cerca.slice(0, 15).map(o => lineaServ(o.s, `<span class="dato">a ${distTxt(o.d)}</span>`)).join("")}</ul>`;
  if (delante.length) s += `<h4>Por delante en los próximos ${DELANTE_KM} km</h4><ul class="lista-serv">${delante.slice(0, 40).map(x => lineaServ(x, extraRuta(x))).join("")}</ul>`;
  if (!sig.length && !cerca.length && ELEGIDAS.size) s += `<p class="dato">No hay servicios de las categorías elegidas por delante ni cerca.</p>`;
  s += `<p class="legal">Servicios de OpenStreetMap descargados el ${fecha((Rt.consultado || "").slice(0, 10))} a menos de ${distTxt(Rt.franja)} del track. Distancias en línea recta. Horarios orientativos: confírmalos por teléfono si dependes de ellos.</p>`;
  $("resultado-cuerpo").innerHTML = s;
  $("resultado").hidden = false; $("resultado").scrollTop = 0;
  activarLineas([...sig, ...cerca.map(o => o.s), ...delante]);
}
function pintarFuera(c, p, origen, prec) {
  const sel = marca.sel;
  $("resultado-cuerpo").innerHTML = `<div class="veredicto fuera"><b>📍 Fuera del track</b><span>${origen === "gps" ? "Estás" : "Ese punto está"} a ${distTxt(c.d)} de la ruta, más lejos de lo descargado (${distTxt(Rt.franja)}).</span></div>
    <p class="botones-fuera"><button type="button" class="boton principal" id="fuera-aqui"><span aria-hidden="true">🔎</span> Buscar aquí en este punto</button>
      <button type="button" class="boton" id="fuera-track">Ir al track (km ${kmTxt(p[2])}, el punto más cercano)</button></p>
    <p class="suave">«Buscar aquí» descarga los servicios y un mapa detallado de unos ${coma(RADIO_LUGAR / 1000)} km alrededor del punto (hace falta cobertura, salvo que ya estén guardados).</p>`;
  $("resultado").hidden = false; $("resultado").scrollTop = 0;
  $("fuera-track").onclick = () => { mapa.setView([p[0], p[1]], Math.max(mapa.getZoom() || 0, 14)); seleccionar(p[0], p[1], "track", null, true); };
  $("fuera-aqui").onclick = async () => {
    if (!(await abrirLugar())) return;
    if (origen === "gps") LG.gps = { lat: sel.lat, lon: sel.lon, prec, t: Date.now() };
    mapa.setView([sel.lat, sel.lon], 15);
    puntoLugar(sel.lat, sel.lon, origen === "gps" ? "gps" : "mapa", prec);
  };
}

$("cerrar-resultado").onclick = () => { $("resultado").hidden = true; };
$("estoy-aqui").onclick = () => {
  if (!navigator.geolocation) { alert("Este navegador no da la ubicación."); return; }
  const b = $("estoy-aqui"); b.disabled = true; b.lastChild.textContent = " Buscando…";
  navigator.geolocation.getCurrentPosition(pos => {
    b.disabled = false; b.lastChild.textContent = " Estoy aquí";
    const la = pos.coords.latitude, lo = pos.coords.longitude, acc = pos.coords.accuracy;
    ultimaPos = { lat: la, lon: lo }; $("centrar").hidden = false;
    if (MODO === "lugar") {
      LG.gps = { lat: la, lon: lo, prec: acc, t: Date.now() };
      mapa.setView([la, lo], Math.max(mapa.getZoom() || 0, 15));
      puntoLugar(la, lo, "gps", acc);
    } else seleccionar(la, lo, "gps", acc);
  }, err => {
    b.disabled = false; b.lastChild.textContent = " Estoy aquí";
    alert(err.code === 1 ? "Sin permiso para la ubicación: actívalo en los ajustes del navegador para esta web (o toca un sitio del mapa)."
      : "No se ha podido saber dónde estás. Prueba al aire libre o toca un sitio del mapa.");
  }, { enableHighAccuracy: true, timeout: 30000, maximumAge: 30000 });
};
$("centrar").onclick = () => { if (ultimaPos) mapa.setView([ultimaPos.lat, ultimaPos.lon], Math.max(mapa.getZoom() || 0, 15)); };
$("ver-categorias").onclick = () => { pintarCategorias($("categorias-dlg")); $("dlg-categorias").showModal(); };
$("categorias-cerrar").onclick = () => { $("dlg-categorias").close(); pintarCategorias($("categorias")); };
$("actualizar").onclick = async () => {
  if (!navigator.onLine) { alert("Sin conexión: para actualizar los servicios hace falta cobertura."); return; }
  if (!confirm("¿Volver a descargar los servicios de OpenStreetMap de esta ruta?")) return;
  const b = $("actualizar"), est = { set textContent(t) { b.textContent = t.length > 14 ? "…" : t; } };
  const ok = await guardarRuta(rutaId, Object.assign({}, Rt), est, { hidden: true, value: 0 }, b);
  b.textContent = "↻ Servicios"; b.disabled = false;
  if (ok) abrirRuta(rutaId, false); else alert("No se han podido descargar los servicios. Comprueba la cobertura.");
};
function cerrarRuta() {
  TiempoRuta.cerrar();
  $("pantalla-ruta").hidden = true; $("pantalla-lista").hidden = false; document.body.classList.remove("en-ruta");
  Rt = null; LG = null; SERV = []; MODO = "ruta"; if (marca) { mapa.removeLayer(marca); marca = null; }
  pintarLista();
}
$("volver").onclick = () => { if (history.state && (history.state.ruta || history.state.lugar)) history.back(); else cerrarRuta(); };
window.addEventListener("popstate", e => {
  if (e.state && e.state.lugar) abrirLugar(false);
  else if (e.state && e.state.ruta) abrirRuta(e.state.ruta, false);
  else if (Rt || LG) cerrarRuta();
});

// ---------- «Buscar aquí»: servicios en RADIO_LUGAR m y mapa IGN Base con más detalle cuanto más cerca del punto.
const RADIO_LUGAR = 5000, MAX_AREAS = 8, CADUCA_DIAS = 30;
const Z_LUGAR = { 11: 5000, 12: 5000, 13: 5000, 14: 5000, 15: 1500, 16: 1500, 17: 600 };   // radio (m) de cada nivel
const CACHE_TESELAS = "heyodin-teselas", CLAVE_LUGAR = new URL("lugar.json", location.href).href;
let LG = null, ocupado = false;

const cajaGrados = (lat, r) => [r / 110540, r / (111320 * Math.cos(lat * Math.PI / 180))];
const aTesela = (lat, lon, z) => { const n = 2 ** z, la = lat * Math.PI / 180;
  return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n)]; };
function teselasDe(lat, lon) {
  const sal = [];
  for (const [z, r] of Object.entries(Z_LUGAR)) {
    const [a, b] = cajaGrados(lat, r);
    const [x0, y0] = aTesela(lat + a, lon - b, +z), [x1, y1] = aTesela(lat - a, lon + b, +z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) sal.push(urlTesela(IGN_BASE, +z, x, y));
  }
  return sal;
}
async function bajarTeselas(urls, progreso, cache = CACHE_TESELAS) {
  const c = await caches.open(cache);
  let i = 0, hechas = 0;
  const una = async () => {
    while (i < urls.length) {
      const u = urls[i++];
      try { if (!(await c.match(u))) { const r = await conTiempo(fetch(u), 20000); if (r.ok) await c.put(u, r); } } catch (e) {}
      progreso(++hechas / urls.length);
    }
  };
  await Promise.all([una(), una(), una(), una(), una(), una()]);
}
// mapa básico de una ruta que no está en VenB móvil: franja estrecha (z11–12 a 2 km, z13 a 1 km, z14 a 400 m)
const CACHE_MAPA_RUTA = "heyodin-mapa-ruta-", FRANJA_MAPA = { 11: 2000, 12: 2000, 13: 1000, 14: 400 }, MAX_TESELAS_RUTA = 1500;
async function estiloRuta(pts) {             // estilo del mapa guardado de una ruta: el más frecuente en 5 puntos (z13)
  let mejor = IGN_BASE, max = 0;
  if (!SEGURA) return mejor;
  for (const t of TESELAS) {
    let n = 0;
    for (let k = 0; k < 5; k++) {
      const q = pts[Math.floor(k * (pts.length - 1) / 4)], [x, y] = aTesela(q[0], q[1], 13);
      try { if (await caches.match(urlTesela(t, 13, x, y))) n++; } catch (e) {}
    }
    if (n > max) { max = n; mejor = t; }
  }
  return mejor;
}
function ponerEstilo(t) { if (ESTILO === t) return; ESTILO = t; if (fondo) fondo.redraw(); }
async function tieneMapaVenB(pts) {          // ¿VenB móvil guardó el mapa de esta ruta? (5 puntos del track, z13)
  if (!SEGURA) return true;
  let si = 0;
  for (let k = 0; k < 5; k++) {
    const q = pts[Math.floor(k * (pts.length - 1) / 4)], [x, y] = aTesela(q[0], q[1], 13);
    for (const t of TESELAS.slice(0, 2)) { try { if (await caches.match(urlTesela(t, 13, x, y))) { si++; break; } } catch (e) {} }
  }
  return si >= 3;
}
function teselasRuta(pts) {
  const hacer = zs => {
    const set = new Set();
    for (const z of zs) {
      const r = FRANJA_MAPA[z];
      for (let i = 0; i < pts.length; i += 8) {
        const q = pts[i], [a, b] = cajaGrados(q[0], r);
        const [x0, y0] = aTesela(q[0] + a, q[1] - b, z), [x1, y1] = aTesela(q[0] - a, q[1] + b, z);
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) set.add(urlTesela(IGN_BASE, z, x, y));
      }
    }
    return [...set];
  };
  const todas = hacer([11, 12, 13, 14]);
  return todas.length <= MAX_TESELAS_RUTA ? todas : hacer([11, 12, 13]);
}
async function leerLugar() {
  try { const r = await (await caches.open(CACHE_RUTAS)).match(CLAVE_LUGAR); return r ? await r.json() : null; } catch (e) { return null; }
}
async function guardarLugar() {
  try {
    await guardarJSON(CLAVE_LUGAR, LG);
    const m = meta();
    m.lugar = LG.areas.length ? { n: LG.areas.length, consultado: LG.areas.map(a => a.consultado).sort().pop() } : null;
    guardarMeta(m);
  } catch (e) {}
}
function servLugar() {
  const vistos = new Set();
  SERV = [];
  for (const a of LG.areas) for (const s of a.serv) if (!vistos.has(s.id)) { vistos.add(s.id); SERV.push(s); }
}
const areaDe = (lat, lon) => LG.areas.find(a => dist(lat, lon, a.lat, a.lon) <= a.r - CERCA_M) || null;
function progresoLugar(t, f) {
  $("resultado-cuerpo").innerHTML = `<p class="dato">${esc(t)}</p><progress max="1" value="${f}" style="width:100%"></progress>`;
  $("resultado").hidden = false;
}
async function nuevaArea(lat, lon) {
  const soltar = await pantallaEncendida();
  let serv, teselas;
  try {
    serv = await OGServ.enCirculo(lat, lon, RADIO_LUGAR, (t, f) => progresoLugar(t + "…", f * 0.4));
    teselas = teselasDe(lat, lon);
    await bajarTeselas(teselas, f => progresoLugar(`Mapa del IGN: ${teselas.length} imágenes…`, 0.4 + f * 0.6));
  } finally { soltar(); }
  const a = { id: Date.now().toString(36), lat, lon, r: RADIO_LUGAR, t: Date.now(), consultado: new Date().toISOString(), serv, datos: OGServ.DATOS, teselas };
  LG.areas.push(a);
  await podar();
  await guardarLugar();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return a;
}
// borra las zonas caducadas y, pasadas MAX_AREAS, las más antiguas; nunca la que rodea tu última posición real
async function podar() {
  const g = LG.gps, fija = a => g && dist(g.lat, g.lon, a.lat, a.lon) <= a.r, limite = Date.now() - CADUCA_DIAS * 864e5;
  LG.areas = LG.areas.filter(a => fija(a) || new Date(a.consultado).getTime() >= limite);
  while (LG.areas.length > MAX_AREAS) {
    const viejas = LG.areas.filter(a => !fija(a)).sort((a, b) => a.t - b.t);
    if (!viejas.length) break;
    LG.areas.splice(LG.areas.indexOf(viejas[0]), 1);
  }
  const usadas = new Set(LG.areas.flatMap(a => a.teselas || []));
  try { const c = await caches.open(CACHE_TESELAS); for (const q of await c.keys()) if (!usadas.has(q.url)) await c.delete(q); } catch (e) {}
}
async function abrirLugar(apilar = true) {
  if (!SEGURA) { alert("Este navegador no deja guardar datos aquí: abre la aplicación desde https://www.vivirenbici.es/uploads/heyodin/"); return false; }
  LG = (await leerLugar()) || { areas: [], gps: null };
  MODO = "lugar"; Rt = null; rutaId = null; paso = null;
  await podar(); await guardarLugar();
  if (LG.gps) ultimaPos = { lat: LG.gps.lat, lon: LG.gps.lon };
  servLugar();
  if (apilar) history.pushState({ lugar: 1 }, "", "#aqui");
  mostrarPantalla("Buscar aquí");
  ponerEstilo(IGN_BASE);
  prepararMapa();
  if (marca) { mapa.removeLayer(marca); marca = null; }
  const c = LG.gps || LG.areas[LG.areas.length - 1];
  mapa.setView(c ? [c.lat, c.lon] : [40.2, -3.7], c ? 15 : 6);
  dibujarLugar();
  setTimeout(() => mapa.invalidateSize(), 50);
  return true;
}
function dibujarLugar() {
  capaTrack.clearLayers();
  for (const a of LG.areas)
    L.circle([a.lat, a.lon], { radius: a.r, color: "#8a4b14", weight: 1.5, dashArray: "4 6", fill: false, interactive: false }).addTo(capaTrack);
  const ult = LG.areas.map(a => a.consultado).sort().pop();
  $("ruta-datos").textContent = LG.areas.length
    ? `${LG.areas.length} zona${LG.areas.length > 1 ? "s" : ""} de ${coma(RADIO_LUGAR / 1000)} km · ${SERV.length} servicios · ${fecha((ult || "").slice(0, 10))}`
    : "Nada descargado todavía";
  pintarServicios();
}
async function puntoLugar(lat, lon, origen, prec) {
  if (ocupado || !LG) return;
  ponerMarca(lat, lon, origen, prec);
  let a = areaDe(lat, lon);
  if (!a) {
    if (!navigator.onLine) {
      $("resultado-cuerpo").innerHTML = `<p class="aviso">Este punto queda fuera de lo descargado y no hay cobertura. Con cobertura, toca otra vez el punto o pulsa «Estoy aquí».</p>`;
      $("resultado").hidden = false; return;
    }
    ocupado = true;
    try {
      a = await nuevaArea(lat, lon); servLugar(); dibujarLugar();
      if ((mapa.getZoom() || 0) < 13 || !mapa.getBounds().contains([lat, lon])) mapa.setView([lat, lon], 15);
    } catch (e) {
      $("resultado-cuerpo").innerHTML = `<p class="aviso">No se han podido descargar los servicios (${esc(e.message)}). Comprueba la cobertura e inténtalo de nuevo.</p>`;
      $("resultado").hidden = false; return;
    } finally { ocupado = false; }
  }
  a.t = Date.now();
  const cerca = cercaDe(lat, lon, RADIO_LUGAR - CERCA_M);
  let s = `<p class="dato">${origen === "gps" ? "📍 Tu posición" : "Punto elegido en el mapa"}${prec ? ` (±${coma(prec)} m)` : ""}</p>` + sinCategorias()
    + avisoAntiguo(a.datos, "Con cobertura, borra en la portada el último «Buscar aquí» y vuelve a buscar.");
  const sig = [], vistos = new Set();
  for (const o of cerca) if (!vistos.has(o.s.c)) { vistos.add(o.s.c); sig.push(o); }
  if (sig.length) s += `<h4>El más cercano de cada tipo</h4><ul class="lista-serv">${sig.map(o => lineaServ(o.s, `<span class="dato">a ${distTxt(o.d)}</span>`)).join("")}</ul>`;
  if (cerca.length) s += `<h4>Todos, del más cercano al más lejano</h4><ul class="lista-serv">${cerca.slice(0, 50).map(o => lineaServ(o.s, `<span class="dato">a ${distTxt(o.d)}</span>`)).join("")}</ul>`;
  else if (ELEGIDAS.size) s += `<p class="dato">No hay servicios de las categorías elegidas a menos de ${distTxt(RADIO_LUGAR - CERCA_M)}.</p>`;
  s += `<p class="legal">Servicios de OpenStreetMap descargados el ${fecha((a.consultado || "").slice(0, 10))} en ${coma(a.r / 1000)} km a la redonda (se guardan ${CADUCA_DIAS} días). Distancias en línea recta. Horarios orientativos.</p>`;
  $("resultado-cuerpo").innerHTML = s;
  $("resultado").hidden = false; $("resultado").scrollTop = 0;
  activarLineas(cerca.map(o => o.s));
}
function pintarLugarGuardado(m) {
  const lg = m.lugar;
  $("lugar-guardado").innerHTML = lg && lg.n ? `<div class="estado"><b>Último «Buscar aquí»:</b> ${lg.n} zona${lg.n > 1 ? "s" : ""} de ${coma(RADIO_LUGAR / 1000)} km guardada${lg.n > 1 ? "s" : ""} · la última del ${fecha((lg.consultado || "").slice(0, 10))}</div>
    <div class="botones"><button type="button" class="boton" id="lugar-abrir">Abrir el último mapa</button>
      <button type="button" class="boton peligro" id="lugar-borrar">Borrar</button></div>` : "";
  if (lg && lg.n) {
    $("lugar-abrir").onclick = () => abrirLugar();
    $("lugar-borrar").onclick = async () => {
      if (!confirm("¿Borrar del móvil los servicios y el mapa de «Buscar aquí»?")) return;
      try { await (await caches.open(CACHE_RUTAS)).delete(CLAVE_LUGAR); await caches.delete(CACHE_TESELAS); } catch (e) {}
      const mm = meta(); delete mm.lugar; guardarMeta(mm); pintarLista();
    };
  }
}
$("buscar-aqui").onclick = async () => { if (await abrirLugar()) $("estoy-aqui").click(); };
// ---------- servidor propio de Overpass (opcional)
$("servidor-url").value = OGServ.propio();
$("servidor-guardar").onclick = async () => {
  const u = $("servidor-url").value = OGServ.completar($("servidor-url").value), est = $("servidor-estado");
  if (u && !OGServ.valePropio(u)) { est.textContent = "Esa dirección no vale. Tiene que ser la IP de un ordenador de tu red local (por ejemplo, http://192.168.1.50:8890), http://127.0.0.1 si el servidor está en este mismo aparato, o una dirección https://."; return; }
  OGServ.ponerPropio(u);
  if (!u) { est.textContent = "Sin servidor propio: se usan los públicos."; return; }
  est.textContent = "Probando… Si el navegador pide permiso para acceder a la red local o a otras aplicaciones del aparato, acéptalo.";
  const r = await OGServ.probarPropio(u, 30000);     // con tiempo para contestar a ese permiso
  est.textContent = r.ok ? `Guardado. Responde: ${r.txt}` : `Guardado, pero ahora ${r.txt}. Se usarán los públicos mientras no responda. Mira «Cómo tener un servidor propio».`;
};
$("abrir-creditos").onclick = () => $("dlg-creditos").showModal();
$("creditos-cerrar").onclick = () => $("dlg-creditos").close();

// ---------- el cielo (cielo.js): desde la portada, en tu posición; desde el mapa, en el punto elegido o en el centro del mapa
$("abrir-cielo").onclick = () => Cielo.abrir();
$("cielo-aqui").onclick = () => {
  const c = marca ? marca.sel : mapa.getCenter();
  Cielo.abrir({ lat: c.lat, lon: marca ? c.lon : c.lng, txt: marca ? (marca.sel.origen === "gps" ? "Tu posición" : "Punto elegido") : "Centro del mapa" });
};

// ---------- arranque
$("version").textContent = VERSION_APP.startsWith("__") ? "" : VERSION_APP;
$("creditos-version").textContent = $("cabecera-version").textContent = $("version").textContent;
$("nueva-franja").innerHTML = FRANJAS.map(f => `<option value="${f}">${distTxt(f)}</option>`).join("");
pintarCategorias($("categorias"));
cambioSeleccion();
// para actualizar.js, que registra sw.js y avisa si hay versión nueva: no recargar durante una descarga ni con el cielo abierto, y volver a la misma pantalla
window.ACTUALIZAR = {
  ocupada: () => ocupado || $("actualizar").disabled || Cielo.estado().abierto,       // las ventanas abiertas las mira actualizar.js
  destino: () => $("pantalla-ruta").hidden ? "" : MODO === "lugar" ? (meta().lugar ? "#aqui" : "") : rutaId ? "#" + encodeURIComponent(rutaId) : "",
};
// contador anónimo (1.02, como VenB móvil): una «instalación» la primera vez que se abre en este navegador y una apertura cada vez;
// no se envía nada del móvil ni de quien la usa, y no se espera respuesta
(function () {
  if (!navigator.onLine || location.protocol !== "https:") return;
  const enviar = e => { try { fetch("contador/contador.php?e=" + e, { method: "POST", cache: "no-store", keepalive: true, credentials: "omit" }).catch(() => {}); } catch (x) {} };
  try { if (!localStorage.getItem("heyodin-instalada")) { localStorage.setItem("heyodin-instalada", "1"); enviar("instalacion"); } } catch (x) {}
  enviar("apertura");
})();
pintarLista().then(() => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id && meta().rutas[id]) { history.replaceState(null, "", location.pathname); abrirRuta(id); }
  else if (id === "cielo") { history.replaceState(null, "", location.pathname); Cielo.abrir(); }
  else if (id === "aqui" && meta().lugar) { history.replaceState(null, "", location.pathname); abrirLugar(); }
});
