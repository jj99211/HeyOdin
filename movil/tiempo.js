// HeyOdin, el tiempo en la tarjeta «El cielo»: previsión de las próximas 24 h donde estás, mapa comarcal (40 km a la redonda)
// y resumen, sin horas, de los tres días siguientes.
// - Datos: Open-Meteo (CC BY 4.0, sin clave). Dos consultas: el punto (todo) y, después, una rejilla de 7 × 7 puntos (el mapa).
//   La posición se envía redondeada a 0,01° (1 km). La primera vez se pide con el botón; después, al abrir la portada, se actualiza
//   sola si ha pasado una hora o te has movido más de 5 km, y solo si el permiso de ubicación ya está dado.
// - Se guarda la última previsión (localStorage «heyodin-tiempo», 36 h), para verla sin cobertura mientras queden horas.
// - La lluvia de Open-Meteo es la de la hora anterior: aquí ll[i] es la que cae entre la hora i y la i + 1.
// - «Cerrar la previsión» pliega la tarjeta y se recuerda («heyodin-tiempo-cerrado»): cerrada, no se actualiza sola.
// - Va después de app.js: usa $, esc, coma, dist, hhmm e IGN_BASE.
// HeyOdin © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const Tiempo = (() => {
  const CLAVE = "heyodin-tiempo", API = "https://api.open-meteo.com/v1/forecast", HORA = 3600e3;
  const RADIO = 40, LADO = 7, HORAS = 24, GUARDAR = 36, MIN_HORAS = 3, CADUCA = HORA, LEJOS = 5000;
  const RUMBOS = ["norte", "nordeste", "este", "sudeste", "sur", "sudoeste", "oeste", "noroeste"];
  const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  let P = null, ini = 0, n = 0, h = 0, mapa = null, lienzo = null, base = null, rotulos = null, anda = 0, bajando = false, mano = false, pueblo = "";

  const CERRADO = "heyodin-tiempo-cerrado";
  let cerrado = false; try { cerrado = !!localStorage.getItem(CERRADO); } catch (e) {}
  function plegar(si) { cerrado = si; try { si ? localStorage.setItem(CERRADO, "1") : localStorage.removeItem(CERRADO); } catch (e) {} }

  // ---------- datos
  const leer = () => { try { const p = JSON.parse(localStorage.getItem(CLAVE)); return p && p.v === 1 ? p : null; } catch (e) { return null; } };
  function rejilla(lat, lon) {                 // de norte a sur y de oeste a este
    const pts = [], paso = 2 * RADIO / (LADO - 1);
    for (let f = 0; f < LADO; f++) for (let c = 0; c < LADO; c++)
      pts.push([lat + (RADIO - f * paso) / 110.54, lon + (c * paso - RADIO) / (111.32 * Math.cos(lat * Math.PI / 180))]);
    return pts;
  }
  async function pedir(params, espera = 12000) {               // si se atasca, un segundo intento; nunca tras una respuesta de error (429…)
    const u = API + "?" + new URLSearchParams({ forecast_hours: GUARDAR + 2, forecast_days: 4, ...params, timezone: "auto", timeformat: "unixtime" });
    const una = async () => { const c = new AbortController(); try { return await conTiempo(fetch(u, { signal: c.signal }).then(async r => [r.status, r.ok ? await r.json() : null]), espera); } finally { c.abort(); } };
    const [estado, datos] = await una().catch(una);
    if (!datos) throw new Error(estado === 429 ? "demasiadas consultas; prueba dentro de un rato" : "el servicio responde " + estado);
    return datos;
  }
  const corre = a => a.slice(1).concat(0), limpia = a => a.map(x => x ?? 0);
  async function descargar(lat, lon) {         // el punto; el mapa llega después, en completarMapa
    lat = +lat.toFixed(2); lon = +lon.toFixed(2);
    const u = await pedir({ latitude: lat, longitude: lon, daily: "sunrise,sunset,weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,cloud_cover_mean,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant",
      hourly: "temperature_2m,precipitation,precipitation_probability,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code" });
    const H = u.hourly, D = u.daily;
    return { v: 1, lat, lon, cuando: Date.now(), t: H.time.map(s => s * 1000), te: limpia(H.temperature_2m), ll: corre(limpia(H.precipitation)),
             pr: corre(limpia(H.precipitation_probability)), nu: limpia(H.cloud_cover), vi: limpia(H.wind_speed_10m), di: limpia(H.wind_direction_10m),
             ra: limpia(H.wind_gusts_10m), co: limpia(H.weather_code), cs: corre(limpia(H.weather_code)),
             sale: u.daily.sunrise.map(s => s * 1000), pone: u.daily.sunset.map(s => s * 1000), g: null,
             dias: D.time.map((s, i) => ({ t: (s + 12 * 3600) * 1000, co: D.weather_code[i], hi: D.temperature_2m_max[i], lo: D.temperature_2m_min[i], ll: D.precipitation_sum[i] ?? 0,
               pr: D.precipitation_probability_max[i] ?? 0, nu: D.cloud_cover_mean[i] ?? 0, vi: D.wind_speed_10m_max[i] ?? 0, ra: D.wind_gusts_10m_max[i] ?? 0, di: D.wind_direction_10m_dominant[i] ?? 0 }))
               .filter(d => d.hi != null && d.lo != null) };
  }
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(P)); } catch (e) {} };
  let mapeando = null;                         // previsión cuyo mapa se está descargando
  const nota = t => { $("tiempo-mapa-nota").textContent = t; $("tiempo-mapa-nota").hidden = !t; };
  async function completarMapa() {
    const p = P;
    if (!p || p.g || mapeando === p || !navigator.onLine) return;
    mapeando = p; nota("Cargando el mapa…");
    let fallo = "";
    try {
      const g = rejilla(p.lat, p.lon), z = await pedir({ latitude: g.map(q => q[0].toFixed(3)).join(), longitude: g.map(q => q[1].toFixed(3)).join(),
        hourly: "precipitation,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code" });
      const d = Array.isArray(z) && z.length === g.length ? p.t.indexOf(z[0].hourly.time[0] * 1000) : -1;      // horas de diferencia, si ha cambiado la hora entre las dos consultas
      if (d < 0) throw new Error("datos incompletos");
      const pon = a => Array(d).fill(a[0]).concat(a).slice(0, p.t.length);
      p.g = z.map(({ hourly: q }) => ({ ll: pon(corre(limpia(q.precipitation))), nu: pon(limpia(q.cloud_cover)), vi: pon(limpia(q.wind_speed_10m)), di: pon(limpia(q.wind_direction_10m)), cs: pon(corre(limpia(q.weather_code))) }));
    } catch (e) { fallo = `No se ha podido cargar el mapa (${e.message}). Pulsa «Actualizar el tiempo» para intentarlo otra vez.`; }
    if (mapeando === p) mapeando = null;
    if (P !== p) return;                       // ya hay una previsión más nueva
    nota(fallo);
    if (p.g) { guardar(); mostrar(); }
  }
  const posicion = reciente => new Promise((si, no) => {
    if (!navigator.geolocation) return no(new Error("este navegador no da la ubicación"));
    navigator.geolocation.getCurrentPosition(p => si([p.coords.latitude, p.coords.longitude]),
      e => no(new Error(e.code === 1 ? "sin permiso para la ubicación: actívalo en los ajustes del navegador para esta web" : "no se ha podido saber dónde estás")),
      { timeout: 25000, maximumAge: reciente ? 30000 : 600000 });
  });
  async function actualizar(aMano) {
    if (bajando) { if (aMano) { mano = true; decir("Actualizando…"); } return; }       // ya había una actualización automática en marcha
    if (!navigator.onLine) { if (aMano) decir("Sin conexión: para descargar la previsión hace falta cobertura."); return; }
    bajando = true; mano = !!aMano;
    if (aMano) decir("Buscando tu posición…");
    try {
      const [la, lo] = await posicion(aMano);
      if (mano || !P || !P.dias || Date.now() - P.cuando > CADUCA || dist(la, lo, P.lat, P.lon) > LEJOS) {
        if (mano) decir("Descargando la previsión…");
        P = await descargar(la, lo); h = 0;
        nota(""); guardar();
        await buscarPueblo();
      }
      decir(""); mostrar();
      if (!cerrado) completarMapa();
    } catch (e) {
      if (mano) decir(`No se ha podido actualizar el tiempo (${e.message}).`);
    } finally { bajando = false; }
  }
  const decir = t => { $("tiempo-estado").textContent = t; $("tiempo-estado").hidden = !t; };
  async function cargarBase() { if (!base) try { base = await (await fetch("espana.json")).json(); } catch (e) {} return base; }
  async function buscarPueblo() {
    pueblo = "";
    if (!(await cargarBase()) || !P) return;
    let min = 15000;
    for (const [x, y, nom] of base.pueblos) { const d = dist(P.lat, P.lon, y, x); if (d < min) { min = d; pueblo = nom; } }
  }

  // ---------- textos
  const noche = t => { const s = P.sale.filter(x => x <= t).pop() || 0, o = P.pone.filter(x => x <= t).pop() || 0; return s <= o; };
  function que(ll, nu, co, mejor) {            // [dibujo, texto]; mejor: es de noche
    const nieva = (co >= 71 && co <= 77) || co === 85 || co === 86;
    if (co >= 95) return ["⛈️", "Tormenta"];
    if (ll >= 0.1) return nieva ? ["🌨️", "Nieve"] : ["🌧️", ll < 1 ? "Lluvia débil" : ll < 5 ? "Lluvia" : "Lluvia fuerte"];
    if (co === 45 || co === 48) return ["🌫️", "Niebla"];
    return nu < 20 ? [mejor ? "🌙" : "☀️", "Despejado"] : nu < 50 ? [mejor ? "🌙" : "🌤️", "Poco nuboso"] : nu < 85 ? [mejor ? "☁️" : "🌥️", "Nuboso"] : ["☁️", "Cubierto"];
  }
  const grados = v => String(Math.round(v)).replace("-", "−").replace(/^−0$/, "0") + "°";
  const mm = v => coma(v, 1);
  const rumbo = d => RUMBOS[Math.round(d / 45) % 8];
  const cuando = t => { const d = new Date(t); return `${DIAS[d.getDay()]} ${d.getDate()}, ${hhmm(d)}`; };
  const cual = i => cuando(P.t[ini + i]);
  const relativo = t => { const d = new Date(t), hoy = new Date(); const m = new Date(); m.setDate(m.getDate() + 1);
    return d.toDateString() === hoy.toDateString() ? "hoy" : d.toDateString() === m.toDateString() ? "mañana" : DIAS[d.getDay()]; };

  function resumen() {
    const k = ini + Math.round(h), [ico, txt] = que(P.ll[k], P.nu[k], P.ll[k] >= 0.1 ? P.cs[k] : P.co[k], noche(P.t[k]));
    $("tiempo-hora").textContent = cual(Math.round(h));
    $("tiempo-ahora").innerHTML = `<span class="ti-ico" aria-hidden="true">${ico}</span><b class="ti-grados">${grados(P.te[k])}</b>
      <ul><li><b>${txt}</b> · nubes ${Math.round(P.nu[k])}\u00a0%</li>
      <li>Viento del ${rumbo(P.di[k])}, <b>${Math.round(P.vi[k])}\u00a0km/h</b> · rachas de\u00a0${Math.round(P.ra[k])}</li>
      <li>${P.ll[k] >= 0.1 ? `Precipitación <b>${mm(P.ll[k])} mm</b> en una hora` : "Sin precipitación"} · probabilidad\u00a0${Math.round(P.pr[k])}\u00a0%</li></ul>`;
  }

  // ---------- gráfica: cuatro franjas con la misma escala de horas
  const M = 12;                                // margen lateral
  const ancho = () => $("tiempo-grafica").clientWidth;
  const xDe = (i, W) => M + i * (W - 2 * M) / (n - 1);
  function flecha(x, y, dir, largo, color, grosor = 1.8) {      // hacia donde sopla
    const c = largo / 2, a = 3.6;
    return `<path transform="translate(${x.toFixed(1)} ${y}) rotate(${Math.round(dir + 180)})" d="M0 ${c}V${-c}M${-a} ${-c + a + .6}L0 ${-c}L${a} ${-c + a + .6}" fill="none" stroke="${color}" stroke-width="${grosor}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  function grafica() {
    const W = ancho(); if (!W || !n) return;
    const X = i => xDe(i, W), t0 = P.t[ini], t1 = P.t[ini + n - 1], XT = t => M + (t - t0) / (t1 - t0) * (W - 2 * M), v = k => P[k].slice(ini, ini + n);
    const te = v("te"), nu = v("nu"), ll = v("ll"), vi = v("vi"), di = v("di"), alto = 304, f = [];
    // noche, de fondo en todas las franjas; amanecer y anochecer, arriba
    const luz = [...P.sale.map(t => [t, 1]), ...P.pone.map(t => [t, 0])].sort((a, b) => a[0] - b[0]);
    let ini0 = noche(t0) ? t0 : null;
    for (const [t, sale] of luz) {
      if (t <= t0 || t >= t1) continue;
      if (sale && ini0) { f.push(`<rect class="g-noche" x="${XT(ini0)}" y="20" width="${XT(t) - XT(ini0)}" height="${alto - 42}"/>`); ini0 = null; } else if (!sale) ini0 = t;
      const x = Math.max(26, Math.min(W - 26, XT(t)));
      f.push(`<line class="g-sol" x1="${XT(t)}" x2="${XT(t)}" y1="18" y2="${alto - 22}"/><text x="${x}" y="13" text-anchor="middle">${sale ? "☀↑" : "☀↓"} ${hhmm(new Date(t))}</text>`);
    }
    if (ini0) f.push(`<rect class="g-noche" x="${XT(ini0)}" y="20" width="${XT(t1) - XT(ini0)}" height="${alto - 42}"/>`);
    const titulo = (y, t) => f.push(`<text class="g-tit" x="${M}" y="${y}">${t}</text>`);
    // temperatura
    titulo(34, "Temperatura (°C)");
    const lo = Math.min(...te), hi = Math.max(...te), Y = q => 94 - (q - lo) / Math.max(hi - lo, 4) * 36;
    f.push(`<path class="g-temp" d="${te.map((q, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(q).toFixed(1)).join("")}"/>`);
    const rot = (i, dy) => f.push(`<circle class="g-punto" cx="${X(i)}" cy="${Y(te[i])}" r="3"/><text class="g-num" x="${Math.max(M + 8, Math.min(W - M - 8, X(i)))}" y="${Y(te[i]) + dy}" text-anchor="middle">${grados(te[i])}</text>`);
    rot(te.indexOf(hi), -7); if (Math.round(hi) !== Math.round(lo)) rot(te.indexOf(lo), 15);
    // nubes
    titulo(126, "Nubes (% del cielo)");
    f.push(`<path class="g-nubes" d="M${X(0)} 162${nu.map((q, i) => `L${X(i).toFixed(1)} ${(162 - q * .3).toFixed(1)}`).join("")}L${X(n - 1)} 162Z"/><line class="g-eje" x1="${M}" x2="${W - M}" y1="162" y2="162"/>`);
    // lluvia
    const max = Math.max(...ll.slice(0, n - 1)), tope = Math.max(max, 2), bw = X(1) - X(0);
    titulo(180, max >= 0.1 ? "Precipitación (mm cada hora)" : "Precipitación: no se espera");
    for (let i = 0; i < n - 1; i++) if (ll[i] >= 0.1) { const a = Math.max(2, ll[i] / tope * 22); f.push(`<rect class="g-lluvia" x="${X(i) + 1}" y="${222 - a}" width="${Math.max(2, bw - 2)}" height="${a}" rx="${Math.min(2, a / 2)}"/>`); }
    if (max >= 0.1) { const i = ll.indexOf(max); f.push(`<text class="g-num" x="${Math.max(M + 10, Math.min(W - M - 10, X(i + .5)))}" y="${218 - max / tope * 22}" text-anchor="middle">${mm(max)}</text>`); }
    f.push(`<line class="g-eje" x1="${M}" x2="${W - M}" y1="222" y2="222"/>`);
    // viento y horas
    titulo(240, "Viento (km/h; la flecha, hacia dónde sopla)");
    const cada = W < 520 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const d = new Date(P.t[ini + i]), H = d.getHours(), x = X(i);
      if (H % cada) continue;
      if (x > M + 3 && x < W - M - 3) f.push(flecha(x, 253, di[i], 15, "#123f3a") + `<text class="g-num" x="${x}" y="275" text-anchor="middle">${Math.round(vi[i])}</text>`);
      f.push(`<text x="${x}" y="${alto - 6}" text-anchor="middle"${H ? "" : ' class="g-num"'}>${H ? H + " h" : DIAS[d.getDay()] + " " + d.getDate()}</text>`);
    }
    f.push(`<g id="g-cursor"><line y1="18" y2="${alto - 22}"/><circle r="4.5"/></g>`);
    $("tiempo-grafica").innerHTML = `<svg viewBox="0 0 ${W} ${alto}" width="${W}" height="${alto}" role="img" aria-label="Previsión por horas de temperatura, nubes, precipitación y viento. Los mismos datos están en la tabla.">${f.join("")}</svg>`;
    grafica.Y = Y; cursor();
  }
  function cursor() {
    const g = document.getElementById("g-cursor"); if (!g) return;
    const x = xDe(h, ancho()), i = Math.min(n - 2, Math.floor(h)), a = P.te[ini + i], b = P.te[ini + i + 1];
    g.setAttribute("transform", `translate(${x} 0)`); g.querySelector("circle").setAttribute("cy", grafica.Y(a + (b - a) * (h - i)));
  }
  function tabla() {
    let s = "<table><thead><tr><th>Hora</th><th>°C</th><th>Nubes</th><th>mm</th><th>Viento (km/h)</th></tr></thead><tbody>";
    for (let i = 0; i < n; i++) { const k = ini + i; s += `<tr><td>${cual(i)}</td><td>${grados(P.te[k])}</td><td>${Math.round(P.nu[k])} %</td><td>${mm(P.ll[k])}</td><td>${Math.round(P.vi[k])} (${rumbo(P.di[k])})</td></tr>`; }
    $("tiempo-tabla").innerHTML = s + "</tbody></table>";
  }

  // ---------- los tres días siguientes: un resumen de cada día (d.t es su mediodía)
  function queDia(d) {
    if (d.co >= 95) return ["⛈️", "Tormentas"];
    if (d.ll >= 0.2) return (d.co >= 71 && d.co <= 77) || d.co === 85 || d.co === 86 ? ["🌨️", "Nieve"] : ["🌧️", d.ll < 2 ? "Lluvia débil" : d.ll < 15 ? "Lluvia" : "Lluvia abundante"];
    return d.nu < 20 ? ["☀️", "Despejado"] : d.nu < 50 ? ["🌤️", "Poco nuboso"] : d.nu < 85 ? ["🌥️", "Nuboso"] : ["☁️", "Cubierto"];
  }
  function siguientes() {
    const fin = new Date(); fin.setHours(24, 0, 0, 0);
    const L = (P.dias || []).filter(d => d.t > +fin).slice(0, 3);
    $("tiempo-dias").hidden = !L.length;
    $("tiempo-dias").innerHTML = "<h4>Los días siguientes</h4>" + L.map(d => {
      const f = new Date(d.t), r = relativo(d.t), [ico, txt] = queDia(d);
      return `<div class="ti-dia"><span class="ti-ico" aria-hidden="true">${ico}</span><div><p><b>${r === "mañana" ? "Mañana, " : ""}${DIAS[f.getDay()]} ${f.getDate()}</b> · ${txt}</p>
        <p>Mínima <b>${grados(d.lo)}</b>, máxima <b>${grados(d.hi)}</b> · nubes ${Math.round(d.nu)}\u00a0%</p>
        <p>${d.ll >= 0.1 ? `Precipitación <b>${mm(d.ll)}\u00a0mm</b> en el día` : "Sin precipitación"} · probabilidad\u00a0${Math.round(d.pr)}\u00a0%</p>
        <p>Viento del ${rumbo(d.di)}, hasta <b>${Math.round(d.vi)}\u00a0km/h</b> · rachas de\u00a0${Math.round(d.ra)}</p></div></div>`;
    }).join("");
  }

  // ---------- mapa comarcal: fondo del IGN (sin cobertura, el mapa base) y, encima, un lienzo con nubes, lluvia y viento
  function prepararMapa() {
    if (mapa || !base) return;
    mapa = L.map("tiempo-mapa", { zoomSnap: 0, zoomControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tap: false, fadeAnimation: false });
    mapa.attributionControl.setPrefix(false);
    mapa.createPane("t-base").style.zIndex = 150; mapa.createPane("t-pueblos").style.zIndex = 420;
    const o = { renderer: L.canvas({ pane: "t-base", padding: .2 }), interactive: false }, g = c => c.map(([x, y]) => [y, x]);
    L.polygon(base.vecinos.map(p => p.map(g)), { ...o, color: "#c9c4b6", weight: 1, fillColor: "#e7e3d8", fillOpacity: 1 }).addTo(mapa);
    L.polygon(base.espana.map(p => p.map(g)), { ...o, color: "#8a9aa3", weight: 1.2, fillColor: "#f7f5ee", fillOpacity: 1 }).addTo(mapa);
    L.polyline(base.rios.map(g), { ...o, color: "#86b6d6", weight: 1.3 }).addTo(mapa);
    L.polyline(base.vias.map(g), { ...o, color: "#d9a066", weight: 1.6 }).addTo(mapa);
    rotulos = L.layerGroup();                  // solo si falta la imagen del IGN, que ya trae los nombres
    L.tileLayer(IGN_BASE.url, { tms: true, opacity: .75, maxZoom: 17, attribution: "Mapa © IGN" })
      .on("tileerror", () => rotulos.addTo(mapa)).on("tileload", () => rotulos.remove()).addTo(mapa);
    L.control.scale({ imperial: false, maxWidth: 90 }).addTo(mapa);
    lienzo = document.createElement("canvas"); lienzo.id = "tiempo-lienzo"; $("tiempo-mapa").append(lienzo);
  }
  function encuadrar() {
    $("tiempo-mapa-caja").hidden = !P.g; if (!P.g) return;
    prepararMapa(); if (!mapa || !$("tiempo-mapa").clientWidth) return;
    mapa.invalidateSize(false);
    const g = rejilla(P.lat, P.lon);
    mapa.fitBounds([g[0], g[g.length - 1]], { animate: false, padding: [0, 0] });
    rotular(); pintarMapa();
  }
  function rotular() {
    rotulos.clearLayers();
    const puestos = [], b = mapa.getBounds();
    for (const [x, y, nom] of [...base.pueblos].sort((p, q) => p[3] - q[3])) {
      if (!b.contains([y, x])) continue;
      const p = mapa.latLngToContainerPoint([y, x]);
      if (puestos.some(q => Math.abs(q.x - p.x) < 85 && Math.abs(q.y - p.y) < 22)) continue;
      puestos.push(p);
      L.marker([y, x], { pane: "t-pueblos", interactive: false, keyboard: false, icon: L.divIcon({ className: "pueblo", html: `<i></i><span>${esc(nom)}</span>`, iconSize: [8, 8], iconAnchor: [4, 4] }) }).addTo(rotulos);
      if (puestos.length >= 14) break;
    }
  }
  const enRejilla = (a, u, v, cols = LADO, filas = LADO) => {             // interpolación bilineal; u, v en casillas
    const c = Math.max(0, Math.min(cols - 1.001, u)), f = Math.max(0, Math.min(filas - 1.001, v)), i = Math.floor(c), j = Math.floor(f), p = c - i, q = f - j, k = j * cols + i;
    return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + cols] * (1 - p) + a[k + cols + 1] * p) * q;
  };
  const AZUL = [[.1, 134, 182, 239, 110], [1, 42, 120, 214, 140], [5, 24, 79, 149, 170], [15, 13, 54, 107, 200]];     // mm/h, color y opacidad
  function azul(q) {
    if (q <= .02) return [134, 182, 239, 0];
    if (q <= .1) return [134, 182, 239, 110 * (q - .02) / .08];
    for (let i = 1; i < AZUL.length; i++) if (q <= AZUL[i][0]) { const a = AZUL[i - 1], b = AZUL[i], f = (q - a[0]) / (b[0] - a[0]); return [1, 2, 3, 4].map(c => a[c] + (b[c] - a[c]) * f); }
    return AZUL[AZUL.length - 1].slice(1);
  }
  const nube = document.createElement("canvas"); nube.width = nube.height = 64;
  // nubes en gris y lluvia en azul, suavizadas. U, V: casilla de la rejilla de cada una de las 64 columnas y filas de la imagen;
  // recorta: se desvanecen en media casilla fuera de la rejilla
  function mancha(cx, W, H, nu, ll, U, V, cols, filas, recorta) {
    const c2 = nube.getContext("2d"), im = c2.createImageData(64, 64), fuera = (q, m) => Math.max(0, 1 - 2 * Math.max(0, -q, q - m + 1));
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const u = U[x], v = V[y], borde = recorta ? fuera(u, cols) * fuera(v, filas) : 1; if (!borde) continue;
      const A = enRejilla(nu, u, v, cols, filas) / 100 * .42, z = azul(enRejilla(ll, u, v, cols, filas)), B = z[3] / 255, T = B + A * (1 - B), o = (y * 64 + x) * 4;
      [108, 118, 130].forEach((q, c) => { im.data[o + c] = T ? (z[c] * B + q * A * (1 - B)) / T : 0; });
      im.data[o + 3] = T * 255 * borde;
    }
    c2.putImageData(im, 0, 0); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = "high"; cx.drawImage(nube, 0, 0, W, H);
  }
  function signo(cx, x, y, d) { cx.textAlign = "center"; cx.textBaseline = "middle"; cx.font = "24px system-ui, sans-serif"; cx.fillStyle = "#000"; cx.fillText(d, x, y); }
  function flechaViento(cx, x, y, vx, vy) {    // hacia donde sopla, con los km/h debajo
    const s = Math.hypot(vx, vy), l = 12 + Math.min(16, s * .4), t = String(Math.round(s));
    cx.save(); cx.lineCap = cx.lineJoin = "round"; cx.translate(x, y - 5); cx.rotate(Math.atan2(vy, vx));
    for (const [c, w] of [["rgba(255,255,255,.9)", 5], ["#123f3a", 2.2]]) { cx.strokeStyle = c; cx.lineWidth = w; cx.beginPath(); cx.moveTo(-l / 2, 0); cx.lineTo(l / 2, 0); cx.moveTo(l / 2 - 5, -4.5); cx.lineTo(l / 2, 0); cx.lineTo(l / 2 - 5, 4.5); cx.stroke(); }
    cx.restore();
    cx.textAlign = "center"; cx.textBaseline = "middle"; cx.lineJoin = "round"; cx.font = "600 11px system-ui, sans-serif"; cx.lineWidth = 3; cx.strokeStyle = "rgba(255,255,255,.9)"; cx.strokeText(t, x, y + 15); cx.fillStyle = "#123f3a"; cx.fillText(t, x, y + 15);
  }
  function pintarMapa() {
    if (!mapa || !P.g) return;
    const W = $("tiempo-mapa").clientWidth, H = $("tiempo-mapa").clientHeight, r = Math.min(3, devicePixelRatio || 1); if (!W) return;
    if (lienzo.width !== Math.round(W * r)) { lienzo.width = Math.round(W * r); lienzo.height = Math.round(H * r); }
    const cx = lienzo.getContext("2d"); cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, W, H);
    const i = Math.min(n - 2, Math.floor(h)), f = h - i, k = ini + i, mezcla = c => P.g.map(q => q[c][k] * (1 - f) + q[c][k + 1] * f);
    const nu = mezcla("nu"), ll = mezcla("ll");
    const vx = P.g.map(q => { const s = j => -q.vi[j] * Math.sin(q.di[j] * Math.PI / 180); return s(k) * (1 - f) + s(k + 1) * f; });
    const vy = P.g.map(q => { const s = j => q.vi[j] * Math.cos(q.di[j] * Math.PI / 180); return s(k) * (1 - f) + s(k + 1) * f; });   // y del lienzo: hacia abajo
    const g = rejilla(P.lat, P.lon), a = mapa.latLngToContainerPoint(g[0]), b = mapa.latLngToContainerPoint(g[g.length - 1]), px = (b.x - a.x) / (LADO - 1), py = (b.y - a.y) / (LADO - 1);
    const lado = [...Array(64).keys()].map(q => (q + .5) / 64);
    mancha(cx, W, H, nu, ll, lado.map(q => (q * W - a.x) / px), lado.map(q => (q * H - a.y) / py));
    // dibujo del tiempo y flechas de viento, alternados; en el centro, tu posición
    const cerca = ini + Math.round(h);
    for (let v = 1; v < LADO - 1; v++) for (let u = 1; u < LADO - 1; u++) {
      const j = v * LADO + u, x = a.x + u * px, y = a.y + v * py;
      if (u === 3 && v === 3) {
        cx.beginPath(); cx.arc(x, y, 7, 0, 7); cx.fillStyle = "#1a73e8"; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = "#fff"; cx.stroke(); continue;
      }
      if (u % 2 && v % 2) {
        signo(cx, x, y, que(ll[j], nu[j], ll[j] >= .1 ? P.g[j].cs[cerca] : 0, noche(P.t[cerca]))[0]); continue;
      }
      flechaViento(cx, x, y, vx[j], vy[j]);
    }
  }

  // ---------- hora elegida y animación
  function ponerHora(v, deslizar = true) {
    h = Math.max(0, Math.min(n - 1, v));
    if (deslizar) { $("tiempo-barra").value = Math.round(h); $("tiempo-barra").setAttribute("aria-valuetext", cual(Math.round(h))); }
    resumen(); cursor(); pintarMapa();
  }
  function parar() { cancelAnimationFrame(anda); anda = 0; $("tiempo-anima").textContent = "▶"; $("tiempo-anima").setAttribute("aria-label", "Ver pasar las horas"); }
  function animar() {
    if (anda) { parar(); ponerHora(Math.round(h)); return; }
    if (h >= n - 1) h = 0;
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches, h0 = h; let t0 = 0;
    $("tiempo-anima").textContent = "⏸"; $("tiempo-anima").setAttribute("aria-label", "Parar");
    const paso = t => {
      if (!t0) t0 = t;
      if (document.hidden || !ancho()) return parar();
      const v = Math.min(n - 1, h0 + (t - t0) / 800);
      ponerHora(suave ? v : Math.floor(v));
      if (v >= n - 1) return parar();
      anda = requestAnimationFrame(paso);
    };
    anda = requestAnimationFrame(paso);
  }

  // ---------- la tarjeta
  function mostrar() {
    const ahora = Date.now(), vale = P && (ini = Math.max(0, P.t.filter(t => t <= ahora).length - 1), n = Math.min(HORAS + 1, P.t.length - 1 - ini), n > MIN_HORAS) && !cerrado;
    $("tiempo-caja").hidden = $("tiempo-cerrar").hidden = !vale;
    $("tiempo-pedir").textContent = vale ? "↻ Actualizar el tiempo" : "🌦️ Ver el tiempo donde estoy";
    if (!vale) { parar(); return; }
    const c = new Date(P.cuando), sale = P.sale.find(t => t > ahora), pone = P.pone.find(t => t > ahora);
    $("tiempo-lugar").textContent = `${pueblo ? `Cerca de ${pueblo}` : "Tu posición"} · descargado ${relativo(P.cuando) === "hoy" ? "hoy" : "el " + fecha(aLocal(c))} a las ${hhmm(c)}`;
    const luz = [[sale, "🌅 Amanecer"], [pone, "🌇 Anochecer"]].filter(x => x[0]).sort((a, b) => a[0] - b[0]);
    $("tiempo-luz").innerHTML = luz.map(([t, q]) => `<span>${q} <b>${hhmm(new Date(t))}</b> <small>${relativo(t)}</small></span>`).join("");
    $("tiempo-barra").max = n - 1;
    grafica(); tabla(); siguientes(); encuadrar(); if (!anda) ponerHora(Math.min(Math.round(h), n - 1));
  }
  async function repasar() {                   // al abrir la portada o volver a ella
    if (document.hidden || !P || !ancho0()) return;
    mostrar();
    if (cerrado) return;
    try { if ((await navigator.permissions.query({ name: "geolocation" })).state === "granted") actualizar(false); } catch (e) {}
  }
  const ancho0 = () => $("tiempo").clientWidth;

  $("tiempo-pedir").onclick = () => {
    if (!cerrado) return actualizar(true);
    plegar(false); h = 0; mostrar();             // lo guardado, al momento; se descarga si es antiguo o te has movido
    actualizar($("tiempo-caja").hidden);
  };
  for (const b of document.querySelectorAll("[data-ti-cerrar]")) b.onclick = () => {
    plegar(true); mano = false; decir(""); mostrar();
    $("tiempo-pedir").scrollIntoView({ block: "nearest" }); $("tiempo-pedir").focus({ preventScroll: true });
  };
  $("tiempo-anima").onclick = animar;
  $("tiempo-barra").oninput = e => { parar(); ponerHora(+e.target.value, false); e.target.setAttribute("aria-valuetext", cual(Math.round(h))); };
  const tocar = e => { if (e.type === "pointermove" && !e.buttons) return; parar(); const W = ancho(); ponerHora(Math.round((e.clientX - $("tiempo-grafica").getBoundingClientRect().left - M) / (W - 2 * M) * (n - 1))); };
  $("tiempo-grafica").addEventListener("pointerdown", tocar); $("tiempo-grafica").addEventListener("pointermove", tocar);
  let w0 = 0;
  new ResizeObserver(() => { const w = ancho0(); if (w === w0) return; const vuelve = !w0; w0 = w; if (w && P) vuelve ? repasar() : mostrar(); }).observe($("tiempo"));
  document.addEventListener("visibilitychange", repasar);
  setInterval(repasar, 10 * 60000);
  P = leer();
  if (P) buscarPueblo().then(repasar); else mostrar();
  return { estado: () => ({ P, ini, n, h, mapa }), actualizar,
           pedir, corre, limpia, que, enRejilla, mancha, signo, flechaViento, grados, rumbo, cuando, relativo };      // para tiempo-ruta.js
})();
