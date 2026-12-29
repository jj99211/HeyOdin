// HeyOdin, el tiempo en toda la zona de una ruta: nubes, lluvia y viento sobre el mapa del track, por horas, durante 3 días.
// - Datos: Open-Meteo, como tiempo.js, del que usa la consulta y los dibujos. Una rejilla de MAX_PUNTOS como mucho que cubre el
//   track y lo que se ve a su alrededor al abrirlo; cuanto más larga es la ruta, más separados están los puntos.
// - Se descarga al pulsar 🌦️ si no hay previsión o tiene más de una hora. La última de cada ruta queda en la caché de rutas
//   (claveDatos(id) + ".tiempo") para verla sin cobertura; se borra con la ruta.
// - Con el tiempo a la vista no se pintan los servicios, y tocar el mapa (o «Estoy aquí») da la previsión de ese punto.
// - Va antes de app.js, que lo llama; lo de app.js y tiempo.js se usa solo al abrirlo.
// HeyOdin © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const TiempoRuta = (() => {
  const el = id => document.getElementById(id);
  const HORA = 3600e3, HORAS = 72, MIN_HORAS = 3, MAX_PUNTOS = 80, MARGEN_KM = 8, CELDA_MIN = 5, PASO_PX = 72, MS_HORA = 350;
  let activo = false, vez = 0, Z = null, ini = 0, n = 0, h = 0, punto = null, anda = 0, capas = null;

  // ---------- datos
  const clave = id => claveDatos(id) + ".tiempo";
  function rejillaDe(b) {                      // b: L.latLngBounds. De norte a sur y de oeste a este
    const N = b.getNorth(), S = b.getSouth(), O = b.getWest(), E = b.getEast();
    const alto = (N - S) * 110.54, ancho = (E - O) * 111.32 * Math.cos((N + S) / 2 * Math.PI / 180);
    let celda = CELDA_MIN, cols, filas;
    do { cols = Math.max(3, Math.ceil(ancho / celda) + 1); filas = Math.max(3, Math.ceil(alto / celda) + 1); celda *= 1.05; } while (cols * filas > MAX_PUNTOS);
    return { N, S, O, E, cols, filas };
  }
  function zona() {                            // el track con un margen y, además, lo que se ve alrededor
    const b = L.latLngBounds(Rt.pts.map(p => [p[0], p[1]])), la = MARGEN_KM / 110.54, lo = MARGEN_KM / (111.32 * Math.cos(b.getCenter().lat * Math.PI / 180));
    return L.latLngBounds([b.getSouth() - la, b.getWest() - lo], [b.getNorth() + la, b.getEast() + lo]).extend(mapa.getBounds());
  }
  async function descargar() {
    const R = rejillaDe(zona()), las = [], los = [];
    for (let f = 0; f < R.filas; f++) for (let c = 0; c < R.cols; c++) {
      las.push((R.N - f * (R.N - R.S) / (R.filas - 1)).toFixed(2)); los.push((R.O + c * (R.E - R.O) / (R.cols - 1)).toFixed(2));
    }
    const z = await Tiempo.pedir({ latitude: las.join(), longitude: los.join(), forecast_hours: HORAS + 3, forecast_days: 5, daily: "sunrise,sunset",
      hourly: "temperature_2m,precipitation,precipitation_probability,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code" }, 20000);
    if (!Array.isArray(z) || z.length !== las.length) throw new Error("datos incompletos");
    const { corre, limpia } = Tiempo, centro = z[Math.floor(z.length / 2)].daily;
    return { v: 1, ...R, cuando: Date.now(), t: z[0].hourly.time.map(s => s * 1000), sale: centro.sunrise.map(s => s * 1000), pone: centro.sunset.map(s => s * 1000),
      g: z.map(({ hourly: q }) => ({ te: limpia(q.temperature_2m), ll: corre(limpia(q.precipitation)), pr: corre(limpia(q.precipitation_probability)), nu: limpia(q.cloud_cover),
        vi: limpia(q.wind_speed_10m), di: limpia(q.wind_direction_10m), ra: limpia(q.wind_gusts_10m), co: limpia(q.weather_code), cs: corre(limpia(q.weather_code)) })) };
  }
  async function leer(id) { try { const r = await (await caches.open(CACHE_RUTAS)).match(clave(id)), p = r && await r.json(); return p && p.v === 1 ? p : null; } catch (e) { return null; } }
  function usar(p) {                           // ¿le quedan horas?
    if (!p) return false;
    const i = Math.max(0, p.t.filter(t => t <= Date.now()).length - 1), m = Math.min(HORAS + 1, p.t.length - 1 - i);
    if (m <= MIN_HORAS) return false;
    const antes = Z ? Z.t[ini] + h * HORA : 0;
    Z = p; ini = i; n = m; h = antes ? Math.max(0, Math.min(n - 1, Math.round((antes - Z.t[ini]) / HORA))) : 0;
    return true;
  }

  // ---------- valores en un punto y a una hora
  const enU = lon => (lon - Z.O) / (Z.E - Z.O) * (Z.cols - 1), enV = lat => (Z.N - lat) / (Z.N - Z.S) * (Z.filas - 1);
  const dentro = (u, v) => u >= 0 && v >= 0 && u <= Z.cols - 1 && v <= Z.filas - 1;
  const cerca = (u, v) => Z.g[Math.round(v) * Z.cols + Math.round(u)];
  const en = (a, u, v) => Tiempo.enRejilla(a, u, v, Z.cols, Z.filas);
  const noche = t => (Z.sale.filter(x => x <= t).pop() || 0) <= (Z.pone.filter(x => x <= t).pop() || 0);
  const vientoX = (q, j) => -q.vi[j] * Math.sin(q.di[j] * Math.PI / 180), vientoY = (q, j) => q.vi[j] * Math.cos(q.di[j] * Math.PI / 180);

  // ---------- dibujo: las manchas de nubes y lluvia, debajo del track; los dibujos y las flechas, encima
  function preparar() {
    if (capas) return;
    capas = [["tiempo-manchas", 350], ["tiempo-signos", 450]].map(([nombre, z]) => {
      const p = mapa.createPane(nombre), c = document.createElement("canvas");
      p.style.zIndex = z; p.style.pointerEvents = "none"; c.style.position = "absolute"; p.append(c); return c;
    });
    mapa.on("move resize zoomend", pintar);
    mapa.on("zoomstart", () => ver(false));
    mapa.on("zoomend", () => ver(activo && !!Z));
  }
  const ver = si => { if (capas) for (const c of capas) c.style.display = si ? "" : "none"; };
  function pintar() {
    if (!activo || !Z || !capas) return;
    const { x: W, y: H } = mapa.getSize(), r = Math.min(3, devicePixelRatio || 1); if (!W || !H) return;
    const [c1, c2] = capas.map(c => {
      const w = Math.round(W * r), a = Math.round(H * r);
      if (c.width !== w || c.height !== a) { c.width = w; c.height = a; c.style.width = W + "px"; c.style.height = H + "px"; }
      L.DomUtil.setPosition(c, mapa.containerPointToLayerPoint([0, 0]));
      const x = c.getContext("2d"); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, W, H); return x;
    });
    const i = Math.min(n - 2, Math.floor(h)), f = h - i, k = ini + i, mezcla = fn => Z.g.map(q => fn(q, k) * (1 - f) + fn(q, k + 1) * f);
    const nu = mezcla((q, j) => q.nu[j]), ll = mezcla((q, j) => q.ll[j]), vx = mezcla(vientoX), vy = mezcla(vientoY);
    const lado = [...Array(64).keys()].map(q => (q + .5) / 64);
    Tiempo.mancha(c1, W, H, nu, ll, lado.map(q => enU(mapa.containerPointToLatLng([q * W, 0]).lng)), lado.map(q => enV(mapa.containerPointToLatLng([0, q * H]).lat)), Z.cols, Z.filas, true);
    // dibujos y flechas alternados, en una cuadrícula fija respecto al mapa para que no bailen al moverlo
    const m = mapa.getPixelBounds().min, hr = ini + Math.round(h), osc = noche(Z.t[hr]);
    for (let a = Math.ceil((m.y + 16) / PASO_PX); a * PASO_PX - m.y < H - 16; a++) for (let b = Math.ceil((m.x + 16) / PASO_PX); b * PASO_PX - m.x < W - 16; b++) {
      const x = b * PASO_PX - m.x, y = a * PASO_PX - m.y, p = mapa.containerPointToLatLng([x, y]), u = enU(p.lng), v = enV(p.lat);
      if (!dentro(u, v)) continue;
      if ((a + b) % 2) Tiempo.flechaViento(c2, x, y, en(vx, u, v), en(vy, u, v));
      else { const l = en(ll, u, v); Tiempo.signo(c2, x, y, Tiempo.que(l, en(nu, u, v), l >= .1 ? cerca(u, v).cs[hr] : 0, osc)[0]); }
    }
  }

  // ---------- panel
  const decir = t => { el("tr-estado").textContent = t; el("tr-estado").hidden = !t; };
  const cual = () => Tiempo.cuando(Z.t[ini + Math.round(h)]);
  function resumen() {
    const u = enU(punto.lon), v = enV(punto.lat), k = ini + Math.round(h);
    el("tr-lugar").textContent = punto.txt;
    if (!dentro(u, v)) { el("tr-ahora").textContent = "Ese punto queda fuera de la zona de la previsión."; return; }
    const val = c => en(Z.g.map(q => q[c][k]), u, v), l = val("ll"), q = cerca(u, v), x = en(Z.g.map(q => vientoX(q, k)), u, v), y = en(Z.g.map(q => vientoY(q, k)), u, v);
    const [ico, txt] = Tiempo.que(l, val("nu"), l >= .1 ? q.cs[k] : q.co[k], noche(Z.t[k])), vi = Math.hypot(x, y);
    el("tr-ahora").innerHTML = `<span class="ti-ico" aria-hidden="true">${ico}</span><b class="ti-grados">${Tiempo.grados(val("te"))}</b>
      <ul><li><b>${txt}</b> · ${l >= .1 ? `<b>${coma(l, 1)}\u00a0mm</b> en una hora` : "sin precipitación"} (prob.\u00a0${Math.round(val("pr"))}\u00a0%)</li>
      <li>Viento del ${Tiempo.rumbo((Math.atan2(-x, y) * 180 / Math.PI + 360) % 360)}, <b>${Math.round(vi)}\u00a0km/h</b> · rachas de\u00a0${Math.round(Math.max(vi, val("ra")))}</li></ul>`;
  }
  function ponerHora(v, deslizar = true) {
    h = Math.max(0, Math.min(n - 1, v));
    if (deslizar) el("tr-barra").value = Math.round(h);
    el("tr-barra").setAttribute("aria-valuetext", cual()); el("tr-hora").textContent = cual();
    resumen(); pintar();
  }
  function parar() { cancelAnimationFrame(anda); anda = 0; el("tr-anima").textContent = "▶"; el("tr-anima").setAttribute("aria-label", "Ver pasar las horas"); }
  function animar() {
    if (anda) { parar(); ponerHora(Math.round(h)); return; }
    if (h >= n - 1) h = 0;
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches, h0 = h; let t0 = 0;
    el("tr-anima").textContent = "⏸"; el("tr-anima").setAttribute("aria-label", "Parar");
    const paso = t => {
      if (!t0) t0 = t;
      if (document.hidden || !activo) return parar();
      const v = Math.min(n - 1, h0 + (t - t0) / MS_HORA);
      ponerHora(suave ? v : Math.floor(v));
      if (v >= n - 1) return parar();
      anda = requestAnimationFrame(paso);
    };
    anda = requestAnimationFrame(paso);
  }
  const reservar = si => { el("tr-datos").hidden = false; el("tr-datos").classList.toggle("reserva", si); };
  function mostrar() {
    ver(!!Z); if (Z) reservar(false); else el("tr-datos").hidden = true;
    if (!Z) return;
    const c = new Date(Z.cuando), dia = Tiempo.relativo(Z.cuando) === "hoy" ? "hoy" : "el " + fecha(aLocal(c));
    el("tr-cuando").textContent = `Descargado ${dia} a las ${hhmm(c)}`;
    el("tr-barra").max = n - 1; ponerHora(h);
  }
  const ajustar = () => { if (mapa) mapa.invalidateSize({ pan: false }); };      // el panel cambia el alto del mapa
  function ponerPunto(lat, lon, origen) {
    const c = masCercano(lat, lon), pueblo = puebloCercano(lat, lon);
    punto = { lat, lon, txt: (origen === "gps" ? "Tu posición" : origen === "salida" ? "Salida" : "Punto elegido") + (origen !== "salida" && c.d <= Rt.franja ? ` · km ${kmTxt(Rt.pts[c.i][2])}` : "") + (pueblo ? ` · cerca de ${pueblo}` : "") };
    if (Z) resumen();
  }

  async function abrir() {
    if (activo || !Rt || MODO !== "ruta") return;
    const yo = ++vez, id = rutaId;
    activo = true; Z = null; h = 0; preparar();
    el("resultado").hidden = true; el("pista").hidden = true; el("tiempo-ruta").hidden = false; reservar(true);      // el hueco de los datos, desde el principio: así el mapa no cambia de alto y el track cabe
    el("ver-tiempo").setAttribute("aria-pressed", "true");
    decir("Cargando el tiempo de la zona…");
    pintarServicios(); ajustar();
    mapa.fitBounds(L.latLngBounds(Rt.pts.map(p => [p[0], p[1]])), { padding: [24, 24], animate: false });
    if (marca) ponerPunto(marca.sel.lat, marca.sel.lon, marca.sel.origen); else ponerPunto(Rt.pts[0][0], Rt.pts[0][1], "salida");
    const guardada = await leer(id);
    if (yo !== vez) return;
    if (usar(guardada)) { mostrar(); ajustar(); }
    if (Z && Date.now() - Z.cuando < HORA) { decir(""); ajustar(); return; }
    if (!navigator.onLine) { decir(Z ? "Sin conexión: es la última previsión guardada." : "Sin conexión, y no hay una previsión guardada de esta ruta."); if (!Z) mostrar(); ajustar(); return; }
    if (Z) decir("Actualizando la previsión…");
    try {
      const p = await descargar();
      if (meta().rutas[id]) guardarJSON(clave(id), p).catch(() => {});
      if (yo !== vez) return;
      parar(); usar(p); decir(""); mostrar();
    } catch (e) {
      if (yo !== vez) return;
      decir(`No se ha podido descargar el tiempo (${e.message}).${Z ? " Es la última previsión guardada." : " Cierra con ✕ y vuelve a pulsar 🌦️ para intentarlo otra vez."}`);
      if (!Z) mostrar();
    }
    ajustar();
  }
  function cerrar() {
    if (!activo) return;
    activo = false; vez++; parar(); ver(false); Z = null;
    el("tiempo-ruta").hidden = true; el("pista").hidden = false; el("ver-tiempo").setAttribute("aria-pressed", "false");
    ajustar(); pintarServicios();
  }

  el("ver-tiempo").onclick = () => activo ? cerrar() : abrir();
  el("tr-cerrar").onclick = () => { cerrar(); el("ver-tiempo").focus({ preventScroll: true }); };
  el("tr-anima").onclick = animar;
  el("tr-barra").oninput = e => { parar(); ponerHora(+e.target.value, false); };
  return { abrir, cerrar, punto: ponerPunto, activo: () => activo, borrar: async id => { try { await (await caches.open(CACHE_RUTAS)).delete(clave(id)); } catch (e) {} }, estado: () => ({ Z, ini, n, h, punto }) };
})();
