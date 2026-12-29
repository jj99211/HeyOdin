// HeyOdin, «El cielo»: estrellas, constelaciones, Luna y planetas desde un punto y a una hora, sin cobertura.
// - cielo.json (scripts/cielo_datos.py): catálogo de Yale hasta la magnitud 6,5, constelaciones y Vía Láctea (d3-celestial).
// - astronomia.js (Astronomy Engine): Sol, Luna, planetas, salidas y puestas. Los dos se cargan al abrir la pantalla.
// - Vectores horizontales: x = norte, y = oeste, z = cénit (los de Astronomy Engine). Proyección estereográfica.
// - Apuntar: el cielo sigue al móvil con sus sensores (deviceorientationabsolute; en iPhone, webkitCompassHeading). La inclinación es
//   buena; el rumbo depende de la brújula, y «Ajustar» lo corrige a mano (desvío) hasta cerrar la pantalla.
// - Va antes que app.js: su «popstate» para el de la app mientras el cielo está abierto, y el mapa de debajo queda como estaba.
// HeyOdin © José A. Jiménez (https://www.vivirenbici.es). Licencia CC BY-NC-SA 4.0.
"use strict";
const Cielo = (() => {
  const $ = id => document.getElementById(id), G = Math.PI / 180, CLAVE = "heyodin-cielo", MIN = 60000, HORA = 60 * MIN;
  const RUMBOS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
  const RUMBOS_TXT = ["norte", "nordeste", "este", "sudeste", "sur", "sudoeste", "oeste", "noroeste"];
  const PLANETAS = [["Mercury", "Mercurio", "#d8c8b0"], ["Venus", "Venus", "#fff6d8"], ["Mars", "Marte", "#ff9a6b"],
                    ["Jupiter", "Júpiter", "#ffe9c4"], ["Saturn", "Saturno", "#f3dc9a"]];
  // otros objetos que se ven a simple vista (AR y declinación J2000, en grados)
  const OTROS = [["Pléyades", 56.75, 24.12, "Cúmulo de estrellas (M45). A simple vista se cuentan seis o siete."],
    ["Híades", 66.75, 15.87, "Cúmulo de estrellas en forma de V, junto a Aldebarán."],
    ["Galaxia de Andrómeda", 10.68, 41.27, "Galaxia (M31), a unos 2,5 millones de años luz: lo más lejano que se ve a simple vista. Necesita un cielo oscuro."],
    ["Nebulosa de Orión", 83.82, -5.39, "Nebulosa (M42) donde nacen estrellas, en la espada de Orión."],
    ["El Pesebre", 130.1, 19.67, "Cúmulo de estrellas (M44), una mancha difusa en Cáncer."],
    ["Cúmulo doble de Perseo", 34.9, 57.13, "Dos cúmulos juntos, entre Perseo y Casiopea."],
    ["Cúmulo de Hércules", 250.42, 36.46, "Cúmulo globular (M13). A simple vista, muy justo; mejor con prismáticos."],
    ["Cúmulo de Ptolomeo", 268.46, -34.79, "Cúmulo de estrellas (M7), junto al aguijón de Escorpio."]];
  let D = null, A = null, cargando = null, abierto = false, cv, cx, W = 0, H = 0;
  let lugar = null, obs = null, t = new Date(), enVivo = true, reloj = 0;
  let az = 180, alt = 35, fov = 95;                          // hacia dónde se mira y campo (grados) en el lado corto
  let vE, vEst, vTrazos, vConst, vVL, vOtros, astros = [], solAlt = -90, B = null, S = 1, sel = null, rotulos = [], pedido = 0, anim = 0, nube = null;
  const anchos = new Map();
  let apunta = false, mira = null, desvio = 0, ajustando = false, absoluto = false, sinNorte = false, norteIOS = null, desde = 0, textoGuia = 0, vela = null;

  // ---------- utilidades
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const plano = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const dos = n => String(n).padStart(2, "0");
  const hm = d => `${dos(d.getHours())}:${dos(d.getMinutes())}`;
  const dm = d => `${dos(d.getDate())}/${dos(d.getMonth() + 1)}`;
  const cuando = d => d.toDateString() === t.toDateString() ? `${hm(d)} h` : `${hm(d)} h (${dm(d)})`;
  const local = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${hm(d)}`;
  const num = (v, d = 0) => v.toFixed(d).replace(".", ",").replace("-", "−");
  const norm360 = x => ((x % 360) + 360) % 360;
  const vec = (a, d) => [Math.cos(d * G) * Math.cos(a * G), Math.cos(d * G) * Math.sin(a * G), Math.sin(d * G)];
  const vecHor = (a, h) => vec(-a, h);                       // acimut desde el norte hacia el este; y = oeste
  const azDe = v => norm360(-Math.atan2(v[1], v[0]) / G);
  const altDe = v => Math.asin(Math.max(-1, Math.min(1, v[2]))) / G;
  const guion = src => new Promise((si, no) => { const s = document.createElement("script"); s.src = src; s.onload = si; s.onerror = () => { s.remove(); no(new Error("no se ha podido cargar " + src)); }; document.head.append(s); });

  function cargar() {
    if (!cargando) cargando = (async () => {
      const [d] = await Promise.all([fetch("cielo.json").then(r => { if (!r.ok) throw new Error("no se han podido cargar las estrellas"); return r.json(); }),
                                     window.Astronomy ? null : guion("astronomia.js")]);
      A = window.Astronomy; D = d; D.N = d.e.length / 4;
      const lista = (n, f) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(f(i), i * 3); return a; };
      D.je = lista(D.N, i => vec(d.e[i * 4] / 100, d.e[i * 4 + 1] / 100));
      D.jv = lista(d.v.length / 3, i => vec(d.v[i * 3], d.v[i * 3 + 1]));
      D.sig = Object.keys(d.c);
      D.jc = lista(D.sig.length, i => vec(d.c[D.sig[i]][3], d.c[D.sig[i]][4]));
      D.jo = lista(OTROS.length, i => vec(OTROS[i][1], OTROS[i][2]));
      // trazos: parejas de puntos seguidos
      const p = []; D.trConst = [];
      D.sig.forEach((s, k) => { for (const tr of d.t[s]) for (let i = 0; i + 3 < tr.length; i += 2) { p.push(...vec(tr[i], tr[i + 1]), ...vec(tr[i + 2], tr[i + 3])); D.trConst.push(k); } });
      D.jt = new Float32Array(p);
    })().catch(e => { cargando = null; throw e; });
    return cargando;
  }

  // ---------- posiciones a la hora elegida
  function girar(j, R) {
    const o = new Float32Array(j.length), r = R.rot;
    for (let i = 0; i < j.length; i += 3) for (let k = 0; k < 3; k++) o[i + k] = r[0][k] * j[i] + r[1][k] * j[i + 1] + r[2][k] * j[i + 2];
    return o;
  }
  const horizontal = (cuerpo, d, refr = "normal") => { const q = A.Equator(cuerpo, d, obs, true, true); return A.Horizon(d, obs, q.ra, q.dec, refr); };
  function calcular() {
    const R = A.Rotation_EQJ_HOR(t, obs);
    vEst = girar(D.je, R); vTrazos = girar(D.jt, R); vConst = girar(D.jc, R); vVL = girar(D.jv, R); vOtros = girar(D.jo, R);
    astros = [];
    const poner = (id, nombre, color, tipo) => {
      const h = horizontal(id, t), il = A.Illumination(id, t);
      astros.push({ id, nombre, color, tipo, v: vecHor(h.azimuth, h.altitude), mag: il.mag, luz: il.phase_fraction });
    };
    poner("Sun", "Sol", "#ffe36b", "sol");
    for (const [id, n, c] of PLANETAS) poner(id, n, c, "planeta");
    poner("Moon", "Luna", "#f4f1e4", "luna");
    solAlt = altDe(astros[0].v);
  }

  // ---------- proyección
  function camara() {
    S = Math.min(W, H) / 4 / Math.tan(fov * G / 4);
    if (apunta && mira) {                                    // la del móvil, girada en horizontal lo que diga el ajuste
      const cd = Math.cos(desvio * G), sd = Math.sin(desvio * G), g = v => [v[0] * cd + v[1] * sd, v[1] * cd - v[0] * sd, v[2]];
      B = { f: g(mira.f), u: g(mira.u) }; B.r = cruz(B.f, B.u); az = azDe(B.f); alt = altDe(B.f); return;
    }
    const a = az * G, h = alt * G, sa = Math.sin(a), ca = Math.cos(a), sh = Math.sin(h), ch = Math.cos(h);
    B = { f: [ch * ca, -ch * sa, sh], u: [-sh * ca, sh * sa, ch], r: [-sa, -ca, 0] };
  }
  function proy(x, y, z) {
    const f = B.f, u = B.u, r = B.r, c = x * f[0] + y * f[1] + z * f[2];
    if (c < -0.85) return null;
    const k = 2 * S / (1 + c);
    return [W / 2 + k * (x * r[0] + y * r[1]), H / 2 - k * (x * u[0] + y * u[1] + z * u[2])];
  }
  const proyDe = (a, i) => proy(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
  const vista = (p, m = 20) => p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m;

  // ---------- dibujo
  const mezcla = (a, b, f) => "rgb(" + a.map((x, i) => Math.round(x + (b[i] - x) * f)).join(",") + ")";
  function fondoCielo() {
    const P = [[-18, [5, 8, 20]], [-12, [9, 16, 38]], [-6, [24, 42, 82]], [0, [62, 88, 130]], [8, [58, 116, 176]]];
    if (solAlt <= P[0][0]) return mezcla(P[0][1], P[0][1], 0);
    for (let i = 1; i < P.length; i++) if (solAlt <= P[i][0]) return mezcla(P[i - 1][1], P[i][1], (solAlt - P[i - 1][0]) / (P[i][0] - P[i - 1][0]));
    return mezcla(P[4][1], P[4][1], 0);
  }
  const TONOS = ["#aebfff", "#c4d2ff", "#dfe6ff", "#ffffff", "#fff6e6", "#ffe6c0", "#ffd3a0", "#ffbf85"];
  const tono = bv => TONOS[Math.max(0, Math.min(7, Math.round((bv + 3) / 2.8)))];
  function rotulo(txt, x, y, { fuente = "12px system-ui, sans-serif", color = "#cdd6e4", centro = false, siempre = false, obj = null } = {}) {
    cx.font = fuente;
    const cl = fuente + txt; if (!anchos.has(cl)) anchos.set(cl, cx.measureText(txt).width);
    const an = anchos.get(cl), al = parseInt(fuente.match(/(\d+)px/)[1], 10), x0 = centro ? x - an / 2 : x;
    const c = [x0 - 3, y - al, x0 + an + 3, y + 4];
    if (!siempre && rotulos.some(r => c[0] < r.c[2] && c[2] > r.c[0] && c[1] < r.c[3] && c[3] > r.c[1])) return;
    rotulos.push({ c, obj });
    cx.fillStyle = color; cx.fillText(txt, x0, y);
  }
  function spriteNube() {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, "rgba(190,205,235,1)"); d.addColorStop(.5, "rgba(190,205,235,.45)"); d.addColorStop(1, "rgba(190,205,235,0)");
    g.fillStyle = d; g.fillRect(0, 0, 64, 64); return c;
  }
  function luna(a, p) {
    // el lado iluminado mira al Sol: dirección, en la pantalla, de un punto un poco más cerca de él
    const s = astros[0].v, m = a.v, q = m.map((x, i) => x + .02 * (s[i] - x * (m[0] * s[0] + m[1] * s[1] + m[2] * s[2]))), l = Math.hypot(...q);
    const p2 = proy(...q.map(x => x / l)), r = Math.max(9, S * .26 * G), k = a.luz;
    cx.save(); cx.translate(p[0], p[1]); if (p2) cx.rotate(Math.atan2(p2[1] - p[1], p2[0] - p[0]));
    cx.fillStyle = "#39404f"; cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fill();
    cx.fillStyle = a.color; cx.beginPath(); cx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    cx.ellipse(0, 0, Math.abs(1 - 2 * k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k < .5); cx.fill();
    cx.restore(); return r;
  }
  function suelo() {
    const s = Math.sin(alt * G), L = W + H;
    cx.save(); cx.translate(W / 2, H / 2); cx.rotate(Math.atan2(B.r[2], B.u[2])); cx.beginPath();      // con el cénit hacia arriba
    if (Math.abs(s) < .01) cx.rect(-L, S * Math.tan(alt * G), 2 * L, L);
    else {                                                  // el horizonte es una circunferencia
      const y = -2 * S * Math.cos(alt * G) / s, r = 2 * S / Math.abs(s);
      if (s > 0) cx.rect(-L, -L, 2 * L, 2 * L);
      cx.moveTo(r, y); cx.arc(0, y, r, 0, 2 * Math.PI);
    }
    cx.fillStyle = "rgba(11,26,22,.86)"; cx.fill("evenodd"); cx.restore();
    cx.strokeStyle = "#5d8f78"; cx.lineWidth = 1.5; cx.beginPath();
    let sube = true;
    for (let a = 0; a <= 360; a += 3) { const p = proy(...vecHor(a, 0)); if (!p) { sube = true; continue; } if (sube) cx.moveTo(p[0], p[1]); else cx.lineTo(p[0], p[1]); sube = false; }
    cx.stroke();
  }
  // si al apuntar van lentos los dibujos (más de 45 ms de media), menos detalle: primero, menos resolución; después, sin Vía Láctea
  let calidad = 0, ultimo = 0, suma = 0, veces = 0;
  function ritmo() {
    const a = performance.now(), d = a - ultimo; ultimo = a;
    if (!apunta || !mira || d > 300 || calidad > 1) return;
    suma += d; if (++veces < 25) return;
    if (suma / veces > 45) { calidad++; requestAnimationFrame(medir); }
    suma = veces = 0;
  }
  function dibujar() {
    pedido = 0;
    if (!abierto || !vEst || !W) return;
    ritmo();
    camara(); rotulos = [];
    cx.fillStyle = fondoCielo(); cx.fillRect(0, 0, W, H);
    cx.textBaseline = "alphabetic";
    const oscuro = Math.max(0, Math.min(1, (-solAlt - 4) / 12));      // la Vía Láctea solo se ve de noche cerrada
    if (oscuro && calidad < 2) {
      nube = nube || spriteNube();
      const r = S * 3.4 * G;
      for (let i = 0; i < vVL.length / 3; i++) { const p = proyDe(vVL, i); if (!vista(p, r)) continue; cx.globalAlpha = oscuro * (.035 + .035 * D.v[i * 3 + 2]); cx.drawImage(nube, p[0] - r, p[1] - r, 2 * r, 2 * r); }
      cx.globalAlpha = 1;
    }
    // trazos de las constelaciones; la elegida, destacada
    for (const elegida of [false, true]) {
      cx.beginPath();
      for (let i = 0; i < D.trConst.length; i++) {
        if ((!!sel && sel.k === "c" && sel.i === D.trConst[i]) !== elegida) continue;
        const a = proyDe(vTrazos, i * 2), b = proyDe(vTrazos, i * 2 + 1);
        if (!a || !b || !(vista(a, 200) || vista(b, 200))) continue;
        cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]);
      }
      cx.strokeStyle = elegida ? "#e8a33c" : "rgba(130,165,215,.5)"; cx.lineWidth = elegida ? 2 : 1; cx.stroke();
    }
    // estrellas: más débiles cuanto menor es el campo
    const lim = Math.min(65, 48 + Math.max(0, 100 - fov) * .24), limNom = fov > 80 ? 14 : fov > 50 ? 22 : fov > 25 ? 32 : 60, esc1 = 1 + Math.max(0, 60 - fov) / 60, nombres = [];
    for (let i = 0; i < D.N; i++) {
      const m = D.e[i * 4 + 2]; if (m > lim) break;
      const p = proyDe(vEst, i); if (!vista(p, 5)) continue;
      const r = Math.max(.55, 3.7 - m * .058) * esc1;
      cx.fillStyle = tono(D.e[i * 4 + 3]);
      if (r < 1) { cx.globalAlpha = .75; cx.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r); cx.globalAlpha = 1; }
      else { cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7); cx.fill(); }
      if (m <= limNom && (D.n[i] || (fov < 25 && D.b[i]))) nombres.push([i, p, r]);
    }
    for (let i = 0; i < OTROS.length; i++) {
      const p = proyDe(vOtros, i); if (!vista(p)) continue;
      cx.strokeStyle = "rgba(160,215,200,.8)"; cx.lineWidth = 1; cx.setLineDash([2, 3]); cx.beginPath(); cx.arc(p[0], p[1], 8, 0, 7); cx.stroke(); cx.setLineDash([]);
    }
    suelo();
    const ciego = v => v[2] < 0 ? .45 : 1;
    for (const a of astros) {
      const p = proy(...a.v); if (!vista(p, 30)) continue;
      let r = 5; cx.globalAlpha = ciego(a.v);
      if (a.tipo === "luna") r = luna(a, p);
      else { r = a.tipo === "sol" ? Math.max(11, S * .27 * G) : Math.max(3.2, 5 - a.mag * .5); cx.fillStyle = a.color; cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7); cx.fill(); }
      rotulo(a.nombre, p[0] + r + 5, p[1] + 5, { fuente: "bold 14px system-ui, sans-serif", color: "#ffd98f", siempre: true, obj: { k: "a", i: a.id } });
      cx.globalAlpha = 1;
    }
    for (let i = 0; i < 8; i++) {
      const p = proy(...vecHor(i * 45, 0)); if (vista(p, 0)) rotulo(RUMBOS[i], p[0], p[1] + 20, { fuente: `bold ${i % 2 ? 13 : 18}px system-ui, sans-serif`, color: i ? "#a9d6c0" : "#ff9c7a", centro: true, siempre: true });
    }
    for (const [i, p, r] of nombres) if (vEst[i * 3 + 2] > 0) rotulo(D.n[i] || D.b[i].split(" ")[0], p[0] + r + 4, p[1] + 4, { obj: { k: "e", i } });
    const rango = fov > 110 ? 1 : fov > 65 ? 2 : 3;
    for (let i = 0; i < D.sig.length; i++) {
      const c = D.c[D.sig[i]]; if (c[2] > rango || vConst[i * 3 + 2] < 0) continue;
      const p = proyDe(vConst, i); if (vista(p, 0)) rotulo(c[0].toUpperCase(), p[0], p[1], { fuente: "11px system-ui, sans-serif", color: "#8fb0dd", centro: true, obj: { k: "c", i } });
    }
    if (fov < 80) for (let i = 0; i < OTROS.length; i++) { const p = proyDe(vOtros, i); if (vista(p) && vOtros[i * 3 + 2] > 0) rotulo(OTROS[i][0], p[0] + 11, p[1] + 4, { color: "#a5dccb", obj: { k: "o", i } }); }
    if (sel && apunta) flecha();
    if (sel && sel.k !== "c") { const p = proy(...vectorDe(sel)); if (vista(p)) { cx.strokeStyle = "#e8a33c"; cx.lineWidth = 2; cx.beginPath(); cx.arc(p[0], p[1], 17, 0, 7); cx.stroke(); } }
  }
  function flecha() {                                        // apuntando: hacia dónde mover el móvil para ver lo elegido
    const v = vectorDe(sel), p = proy(...v); if (vista(p, -15)) return;
    const x = v[0] * B.r[0] + v[1] * B.r[1] + v[2] * B.r[2], y = -(v[0] * B.u[0] + v[1] * B.u[1] + v[2] * B.u[2]);
    const g = Math.round(Math.acos(Math.max(-1, Math.min(1, v[0] * B.f[0] + v[1] * B.f[1] + v[2] * B.f[2]))) / G), r = Math.min(W, H) * .3;
    cx.save(); cx.translate(W / 2, H * .4); cx.rotate(Math.atan2(y, x)); cx.fillStyle = "#e8a33c";
    cx.beginPath(); cx.moveTo(r, 0); cx.lineTo(r - 30, -17); cx.lineTo(r - 22, 0); cx.lineTo(r - 30, 17); cx.closePath(); cx.fill(); cx.restore();
    rotulo(`${nombreDe(sel)}, a ${g}°`, W / 2, H * .4 + 5, { fuente: "bold 15px system-ui, sans-serif", color: "#ffd98f", centro: true, siempre: true });
  }
  const pintar = () => { if (!pedido) pedido = requestAnimationFrame(dibujar); };

  // ---------- objetos: {k: "e" estrella | "c" constelación | "a" astro | "o" otro, i}
  const trio = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
  const vectorDe = o => o.k === "e" ? trio(vEst, o.i) : o.k === "c" ? trio(vConst, o.i) : o.k === "o" ? trio(vOtros, o.i) : astros.find(a => a.id === o.i).v;
  const nombreDe = o => o.k === "e" ? D.n[o.i] || D.b[o.i] || "Estrella sin nombre"
    : o.k === "c" ? D.c[D.sig[o.i]][0] : o.k === "o" ? OTROS[o.i][0] : astros.find(a => a.id === o.i).nombre;
  function j2000(o) {                                        // [AR en horas, declinación]
    if (o.k === "e") return [D.e[o.i * 4] / 1500, D.e[o.i * 4 + 1] / 100];
    if (o.k === "c") { const c = D.c[D.sig[o.i]]; return [c[3] / 15, c[4]]; }
    if (o.k === "o") return [OTROS[o.i][1] / 15, OTROS[o.i][2]];
    const q = A.Equator(o.i, t, obs, false, true); return [q.ra, q.dec];
  }
  const constDe = o => D.c[A.Constellation(...j2000(o)).symbol][0];
  const cuerpoDe = o => { if (o.k === "a") return o.i; const q = j2000(o); A.DefineStar("Star1", q[0], q[1], 1000); return "Star1"; };
  const rumboTxt = a => RUMBOS_TXT[Math.round(a / 45) % 8];
  function alturaTxt(h) {
    if (h > 80) return "casi en la vertical";
    const p = Math.round(h / 10);
    return p < 1 ? "pegado al horizonte" : p === 1 ? "un puño por encima del horizonte" : `unos ${p} puños por encima del horizonte`;
  }
  const DIST = 28;
  function tocado(x, y) {
    let mejor = null, nota = 1e9;
    const probar = (o, v, extra) => { if (v[2] < 0) return; const p = proy(...v); if (!p) return; const d = Math.hypot(p[0] - x, p[1] - y); if (d < DIST && d + extra < nota) { nota = d + extra; mejor = o; } };
    for (const a of astros) probar({ k: "a", i: a.id }, a.v, -12);
    for (let i = 0; i < OTROS.length; i++) probar({ k: "o", i }, trio(vOtros, i), 2);
    const lim = Math.min(65, 48 + Math.max(0, 100 - fov) * .24);
    for (let i = 0; i < D.N && D.e[i * 4 + 2] <= lim; i++) probar({ k: "e", i }, trio(vEst, i), D.e[i * 4 + 2] * .3);
    const r = rotulos.find(q => q.obj && x > q.c[0] - 4 && x < q.c[2] + 4 && y > q.c[1] - 6 && y < q.c[3] + 6);
    return r && (r.obj.k === "c" ? nota > 10 : true) ? r.obj : mejor;
  }
  const FASES = ["Luna nueva", "Luna creciente", "Cuarto creciente", "Gibosa creciente", "Luna llena", "Gibosa menguante", "Cuarto menguante", "Luna menguante"];
  const faseTxt = d => FASES[Math.round(A.MoonPhase(d) / 45) % 8];
  const suceso = (c, dir, desde, dias = 2) => { const r = A.SearchRiseSet(c, obs, dir, desde, dias); return r ? r.date : null; };
  // en las próximas 24 h, cuándo está más alto con el cielo oscuro (el Sol, a más de 9° bajo el horizonte)
  function mejorHora(c) {
    let m = null, a = 8;
    for (let k = 1; k <= 96 && c !== "Sun"; k++) { const d = new Date(+t + k * 15 * MIN), h = horizontal(c, d).altitude; if (h > a && horizontal("Sun", d).altitude < -9) { a = h; m = d; } }
    return m;
  }
  function ficha() {
    if (!sel) { $("cielo-ficha").hidden = true; return; }
    const v = vectorDe(sel), h = altDe(v), a = azDe(v), c = cuerpoDe(sel);
    const sale = suceso(c, +1, t), pone = suceso(c, -1, t), max = A.SearchHourAngle(c, obs, 0, t);
    let que, txt = "";
    if (sel.k === "e") {
      que = `Estrella · en ${constDe(sel)}${D.b[sel.i] && D.n[sel.i] ? ` · ${D.b[sel.i]}` : ""} · magnitud ${num(D.e[sel.i * 4 + 2] / 10, 1)}`;
      if (D.l[sel.i]) txt = `Está a unos ${num(D.l[sel.i], D.l[sel.i] % 1 ? 1 : 0)} años luz.`;
      if (D.n[sel.i] === "Estrella Polar") txt += " Marca el norte: no se mueve en toda la noche, y su altura es, más o menos, tu latitud.";
    } else if (sel.k === "c") que = `Constelación · en latín, ${D.c[D.sig[sel.i]][1]}`;
    else if (sel.k === "o") { que = `En ${constDe(sel)}`; txt = OTROS[sel.i][3]; }
    else {
      const x = astros.find(q => q.id === sel.i);
      que = x.tipo === "sol" ? "La estrella más cercana" : x.tipo === "luna" ? `${faseTxt(t)} · iluminada al ${num(x.luz * 100)} %` : `Planeta · en ${constDe(sel)} · magnitud ${num(x.mag, 1)}`;
      if (x.tipo === "sol") txt = "No lo mires directamente, ni con prismáticos ni a través de la cámara.";
    }
    const pos = h > 0 ? `Mira al <b>${rumboTxt(a)}</b> (${Math.round(a) % 360}°), a <b>${Math.round(h)}°</b> de altura: ${alturaTxt(h)}.`
      : max.hor.altitude <= 0 ? "Desde aquí no llega a salir." : "Ahora está <b>bajo el horizonte</b>.";
    const luz = h > 0 && solAlt > -6 && !(sel.k === "a" && (sel.i === "Sun" || sel.i === "Moon")) ? `<p class="cielo-nota">A esta hora hay demasiada luz para verlo bien.</p>` : "";
    const horas = max.hor.altitude > 0 ? [[sale, "Sale: "], [max.time.date, "Más alto: ", `, a ${Math.round(max.hor.altitude)}°`], [pone, "Se pone: "]].filter(x => x[0]).sort((x, y) => x[0] - y[0])
      .map(x => x[1] + cuando(x[0]) + (x[2] || "")).concat(!pone && h > 0 ? "No se pone nunca" : []).join(" · ") : "";
    const mejor = h <= 0 && max.hor.altitude > 0 ? mejorHora(c) : null, esSol = sel.k === "a" && sel.i === "Sun";
    $("cielo-ficha-cuerpo").innerHTML = `<h3>${esc(nombreDe(sel))}</h3><p class="cielo-que">${esc(que)}</p><p>${pos}</p>${luz}${txt ? `<p>${esc(txt)}</p>` : ""}${horas ? `<p class="cielo-que">${horas}</p>` : ""}`
      + (mejor ? `<button type="button" class="boton" id="cielo-ir">Ver a las ${cuando(mejor)}</button>` : h <= 0 && max.hor.altitude > 0 && !esSol ? `<p class="cielo-nota">En estas fechas solo está sobre el horizonte de día o muy bajo.</p>` : "");
    $("cielo-ficha").hidden = false;
    if ($("cielo-ir")) $("cielo-ir").onclick = () => { ponerHora(mejor); mirar(sel); };
  }
  function elegir(o, ir) { sel = o; ficha(); if (o && ir) mirar(o); pintar(); }
  function mirar(o) {
    if (apunta) { pintar(); return; }                        // manda el móvil: la flecha dice hacia dónde moverlo
    const v = vectorDe(o), a1 = azDe(v), a0 = az, h0 = alt, f0 = fov, f1 = Math.min(fov, o.k === "c" ? 70 : 60),
      h1 = Math.max(-25, Math.min(88, altDe(v) - f1 * .25));      // algo por encima del centro: abajo está la ficha
    const da = ((a1 - a0 + 540) % 360) - 180, ini = performance.now(), dura = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 600;
    cancelAnimationFrame(anim);
    const paso = ahora => { const f = Math.min(1, Math.max(0, (ahora - ini) / dura)), s = f * f * (3 - 2 * f); az = norm360(a0 + da * s); alt = h0 + (h1 - h0) * s; fov = f0 + (f1 - f0) * s; pintar(); if (f < 1 && abierto) anim = requestAnimationFrame(paso); };
    anim = requestAnimationFrame(paso);
  }

  // ---------- hora y lugar
  function ponerHora(d, vivo = false) {
    if (!d || isNaN(d)) return;
    t = new Date(d); enVivo = vivo;
    calcular(); cabecera(); if (sel) ficha(); if (!$("cielo-noche").hidden) noche(); pintar();
  }
  function cabecera() {
    $("cielo-hora").value = local(t);
    $("cielo-ahora").classList.toggle("activo", enVivo);
    const luz = solAlt > -.8 ? "de día" : solAlt > -6 ? "crepúsculo" : solAlt > -18 ? "casi de noche" : "noche cerrada";
    $("cielo-datos").textContent = `${lugar.txt} · ${luz}`;
  }
  function ponerLugar(l) {
    lugar = l; obs = new A.Observer(l.lat, l.lon, 0);
    if (!l.defecto) try { localStorage.setItem(CLAVE, JSON.stringify({ lat: l.lat, lon: l.lon })); } catch (e) {}
  }
  function ubicar() {
    if (!navigator.geolocation) { avisar("Este navegador no da la ubicación."); return; }
    const b = $("cielo-gps"); b.disabled = true;
    navigator.geolocation.getCurrentPosition(p => { b.disabled = false; if (!abierto) return; ponerLugar({ lat: p.coords.latitude, lon: p.coords.longitude, txt: "Tu posición" }); ponerHora(t, enVivo); },
      e => { b.disabled = false; avisar((e.code === 1 ? "Sin permiso para la ubicación: actívalo en los ajustes del navegador." : "No se ha podido saber dónde estás. Prueba al aire libre.") + (lugar ? ` Se muestra el cielo de: ${lugar.txt.toLowerCase().replace("españa", "España")}.` : "")); },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 600000 });
  }
  let quitar = 0;
  function avisar(m) {                                       // se quita solo, o al tocarlo
    $("cielo-aviso-txt").textContent = m; $("cielo-aviso").hidden = false;
    clearTimeout(quitar); quitar = setTimeout(() => { $("cielo-aviso").hidden = true; }, 9000);
  }

  // ---------- «Esta noche»: de mediodía a mediodía. De madrugada, la noche en curso; desde que sale el Sol, la que viene
  function noche() {
    const m = new Date(t);
    if (m.getHours() < 12) {
      const cero = new Date(m); cero.setHours(0, 0, 0, 0);
      const amanece = suceso("Sun", +1, cero, .5);           // null si no sale antes de mediodía: sigue la noche anterior
      if (!amanece || m < amanece) m.setDate(m.getDate() - 1);
    }
    m.setHours(12, 0, 0, 0);
    const alturaSol = (dir, h, desde) => { const r = A.SearchAltitude("Sun", obs, dir, desde, 1, h); return r ? r.date : null; };
    const ocaso = suceso("Sun", -1, m, 1), orto = suceso("Sun", +1, m, 1), civil = alturaSol(-1, -6, m), cerrada = alturaSol(-1, -18, m), alba = cerrada && alturaSol(+1, -18, cerrada);
    const fila = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`, h = d => d ? `${hm(d)} h` : "—";
    let s = `<h3>Noche del ${dm(m)}</h3><table>${fila("Se pone el Sol", h(ocaso))}${fila("Fin del crepúsculo (hace falta luz)", h(civil))}${fila("Noche cerrada", cerrada ? `${h(cerrada)}${alba ? ` a ${h(alba)}` : ""}` : "no llega a haberla")}${fila("Sale el Sol", h(orto))}`;
    const ls = suceso("Moon", +1, m, 1), lp = suceso("Moon", -1, m, 1), med = new Date(+m + 12 * HORA);
    s += fila("Luna", `${faseTxt(med)}, ${num(A.Illumination("Moon", med).phase_fraction * 100)} %<br>${[[ls, "sale"], [lp, "se pone"]].filter(x => x[0]).sort((a, b) => a[0] - b[0]).map(x => `${x[1]} a las ${h(x[0])}`).join(", ")}`) + "</table><h4>Planetas a simple vista</h4>";
    const oscuros = []; for (let k = 0; k < 96; k++) { const d = new Date(+m + k * 15 * MIN); if (horizontal("Sun", d).altitude < -6) oscuros.push(d); }
    const ver = [];
    for (const [id, n] of PLANETAS) {
      const p = oscuros.filter(d => horizontal(id, d).altitude > 5); if (!p.length) continue;
      const a = horizontal(id, p[0]), z = horizontal(id, p[p.length - 1]);
      ver.push(`<li><button type="button" class="enlace" data-p="${id}" data-t="${+p[Math.floor(p.length / 2)]}">${n}</button>: de ${h(p[0])} (${rumboTxt(a.azimuth)}) a ${h(p[p.length - 1])} (${rumboTxt(z.azimuth)})</li>`);
    }
    s += ver.length ? `<ul>${ver.join("")}</ul>` : "<p>Ninguno esta noche.</p>";
    $("cielo-noche-cuerpo").innerHTML = s + `<p class="cielo-nota">Horas para un horizonte despejado: con montañas alrededor, el Sol y los astros se ponen antes.</p>`;
    for (const b of $("cielo-noche-cuerpo").querySelectorAll("[data-p]")) b.onclick = () => { panel(null); ponerHora(new Date(+b.dataset.t)); elegir({ k: "a", i: b.dataset.p }, true); };
  }

  // ---------- búsqueda
  function buscar() {
    const q = plano($("cielo-texto").value.trim()), todo = [];
    const meter = (o, tipo, alias = "") => { const n = nombreDe(o); if (!q ? (tipo !== "constelación" && vectorDe(o)[2] > 0) : (plano(n) + " " + plano(alias)).includes(q)) todo.push({ o, n, tipo, z: vectorDe(o)[2] }); };
    for (const a of astros) meter({ k: "a", i: a.id }, a.tipo === "planeta" ? "planeta" : "astro");
    OTROS.forEach((x, i) => meter({ k: "o", i }, "cúmulo, nebulosa o galaxia", x[3]));
    for (const i of Object.keys(D.n).map(Number).sort((a, b) => a - b)) if (q || i < 25) meter({ k: "e", i }, "estrella", D.b[i] || "");
    D.sig.forEach((s, i) => meter({ k: "c", i }, "constelación", D.c[s][1]));
    if (q) todo.sort((a, b) => plano(b.n).startsWith(q) - plano(a.n).startsWith(q));
    $("cielo-lista").innerHTML = (q ? "" : `<li class="cielo-nota">Ahora sobre el horizonte:</li>`) + (todo.slice(0, 60).map((x, k) => `<li><button type="button" data-k="${k}"><b>${esc(x.n)}</b> <small>${x.tipo}${x.z < 0 ? " · bajo el horizonte" : ""}</small></button></li>`).join("") || `<li class="cielo-nota">No hay nada con ese nombre.</li>`);
    for (const b of $("cielo-lista").querySelectorAll("[data-k]")) b.onclick = () => { panel(null); elegir(todo[b.dataset.k].o, true); };
  }
  function panel(id) {                                       // abre uno de los paneles y cierra lo demás
    for (const p of ["cielo-noche", "cielo-buscador"]) $(p).hidden = p !== id;
    if (id) { sel = null; ficha(); pintar(); }
    if (id === "cielo-noche") noche();
    if (id === "cielo-buscador") { $("cielo-texto").value = ""; buscar(); }
  }

  // ---------- apuntar con el móvil
  const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unidad = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  function orientacion(alfa, beta, gama) {                   // ángulos del W3C → hacia dónde mira la trasera del móvil y dónde queda su parte de arriba
    const [cA, sA, cB, sB, cC, sC] = [alfa, beta, gama].flatMap(x => [Math.cos(x * G), Math.sin(x * G)]);
    const X = [cA * cC - sA * sB * sC, cC * sA + cA * sB * sC, -cB * sC], Y = [-cB * sA, cA * cB, sB], Z = [cC * sA * sB + cA * sC, sA * sC - cA * cC * sB, cB * cC];
    const giro = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * G, hor = v => [v[1], -v[0], v[2]];   // este, norte, arriba → norte, oeste, cénit
    return { f: hor(Z.map(x => -x)), u: hor(X.map((x, i) => Math.sin(giro) * x + Math.cos(giro) * Y[i])) };
  }
  function sensor(e) {
    if (!apunta || e.alpha === null || e.beta === null || e.gamma === null) return;
    let alfa = e.alpha;
    const rumbo = e.webkitCompassHeading;
    if (typeof rumbo === "number" && rumbo >= 0) {           // iPhone: alfa no parte del norte; la brújula vale con el móvil poco levantado
      if (norteIOS === null || (Math.abs(e.beta) < 50 && Math.abs(e.gamma) < 30)) norteIOS = norm360(360 - rumbo - alfa);
      alfa += norteIOS;
    } else if (e.type === "deviceorientationabsolute" || e.absolute) absoluto = true;
    else {
      if (absoluto || performance.now() - desde < 1500) return;   // sin brújula: solo si no llega nada mejor
      if (!sinNorte) { sinNorte = true; avisar("Este móvil no dice dónde está el norte. Pulsa «Ajustar» y arrastra el cielo hasta que coincida con el real."); }
    }
    const n = orientacion(alfa, e.beta, e.gamma);
    if (!mira) { mira = n; $("cielo-guia").hidden = false; primera(); }
    else {                                                   // suavizado: quieto, sin temblor; en movimiento, sin retraso
      const d = Math.hypot(...n.f.map((x, i) => x - mira.f[i]), ...n.u.map((x, i) => x - mira.u[i])) / G, k = Math.min(.6, .07 + d * .05);
      if (d < .03) return;
      const f = unidad(mira.f.map((x, i) => x + (n.f[i] - x) * k)), u0 = mira.u.map((x, i) => x + (n.u[i] - x) * k), p = f[0] * u0[0] + f[1] * u0[1] + f[2] * u0[2];
      mira = { f, u: unidad(u0.map((x, i) => x - p * f[i])) };
    }
    pintar();
    const ahora = performance.now();
    if (!ajustando && ahora - textoGuia > 250) { textoGuia = ahora; $("cielo-guia-txt").textContent = `${rumboTxt(az)}, ${Math.round(alt)}°`; }
  }
  function primera() {
    try { if (localStorage.getItem(CLAVE + "-apuntar")) return; localStorage.setItem(CLAVE + "-apuntar", "1"); } catch (e) { return; }
    if (!sinNorte) avisar("Apunta al cielo con la parte de atrás del móvil. Si no coincide con el real, haz un ocho en el aire con él para calibrar la brújula o pulsa «Ajustar».");
  }
  // manual: lo ha pedido con el botón (si no hay sensores, se dice). En iPhone hay que llamarla directamente desde un toque
  async function apuntar(manual) {
    const E = window.DeviceOrientationEvent;
    if (!E) { if (manual) avisar("Este aparato no tiene sensores de movimiento: gira el cielo con el dedo."); return; }
    let negado = false;                                      // iPhone y Chrome reciente piden permiso; aun negado se escucha, por si llegan datos
    if (E.requestPermission) try { negado = await E.requestPermission() !== "granted"; } catch (e) { negado = true; }
    if (!abierto || apunta) return;
    apunta = true; mira = null; absoluto = sinNorte = false; norteIOS = null; desde = performance.now(); fov = Math.min(fov, 70);
    cancelAnimationFrame(anim);
    for (const t of ["deviceorientationabsolute", "deviceorientation"]) window.addEventListener(t, sensor);
    marcarApuntar(); despierta();
    setTimeout(() => { if (apunta && !mira) {
      soltar();
      if (negado && (manual || matchMedia("(pointer: coarse)").matches)) avisar("El cielo no puede seguir al móvil: falta el permiso de los sensores de movimiento. Actívalo en los ajustes del navegador para esta web (en Chrome, Configuración de sitios → Sensores de movimiento) y pulsa 🧭.");
      else if (manual) avisar("No llegan datos de los sensores de movimiento: gira el cielo con el dedo.");
    } }, 3000);
  }
  function soltar() {
    if (!apunta) return;
    apunta = false; mira = null; alt = Math.max(-25, Math.min(90, alt)); ajustar(false);
    for (const t of ["deviceorientationabsolute", "deviceorientation"]) window.removeEventListener(t, sensor);
    if (vela) { vela.release().catch(() => {}); vela = null; }
    $("cielo-guia").hidden = true; marcarApuntar(); pintar();
  }
  const marcarApuntar = () => { $("cielo-apuntar").classList.toggle("activo", apunta); $("cielo-apuntar").setAttribute("aria-pressed", apunta); };
  async function despierta() { try { const v = await navigator.wakeLock.request("screen"); if (apunta) vela = v; else v.release(); } catch (e) {} }     // que no se apague la pantalla
  function ajustar(si) {
    ajustando = si; textoGuia = 0;
    if (si) { panel(null); elegir(null); $("cielo-guia-txt").textContent = "Arrastra el cielo hasta que la Luna o una estrella coincida con la real"; }
    $("cielo-ajustar").textContent = si ? "Hecho" : "Ajustar"; $("cielo-sin-ajuste").hidden = !si;
  }

  // ---------- gestos: arrastrar, pellizcar y tocar
  function gestos() {
    const P = new Map(); let movido = 0, sep = 0;
    const zoom = f => { fov = Math.max(8, Math.min(150, fov * f)); pintar(); };
    cv.addEventListener("pointerdown", e => { cancelAnimationFrame(anim); cv.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) movido = 0; else movido = 99; sep = 0; });
    cv.addEventListener("pointermove", e => {
      const a = P.get(e.pointerId); if (!a) return;
      const dx = e.clientX - a[0], dy = e.clientY - a[1]; P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 2) { const [p, q] = [...P.values()], s = Math.hypot(p[0] - q[0], p[1] - q[1]); if (sep && s > 10) zoom(sep / s); sep = s; }
      movido += Math.abs(dx) + Math.abs(dy);
      if (movido < 6) return;
      if (apunta && mira) {
        if (P.size > 1) return;                              // con dos dedos, solo ampliar
        if (ajustando) { desvio = norm360(desvio - dx / (S * G) / Math.max(.3, Math.cos(alt * G))); pintar(); return; }
        if (movido < 30) return;
        soltar(); avisar("El cielo ya no sigue al móvil. Pulsa 🧭 para volver a apuntar.");
      }
      const g = 1 / (S * G * P.size);
      az = norm360(az - dx * g / Math.max(.2, Math.cos(alt * G))); alt = Math.max(-25, Math.min(90, alt + dy * g)); pintar();
    });
    const fin = e => { if (!P.delete(e.pointerId)) return; sep = 0; if (e.type === "pointerup" && !P.size && movido < 6 && B) { const r = cv.getBoundingClientRect(); elegir(tocado(e.clientX - r.left, e.clientY - r.top)); } };
    cv.addEventListener("pointerup", fin); cv.addEventListener("pointercancel", fin);
    cv.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
  }
  function medir() {
    if (!abierto) return;
    const r = cv.getBoundingClientRect(), d = Math.min(calidad ? 1.25 : 2.5, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); cx.setTransform(d, 0, 0, d, 0, 0); pintar();
  }

  // ---------- abrir y cerrar
  let listo = false, colorTema = "";
  function preparar() {
    if (listo) return; listo = true;
    cv = $("cielo-lienzo"); cx = cv.getContext("2d"); gestos();
    new ResizeObserver(medir).observe(cv);
    $("cielo-volver").onclick = () => { if (history.state && history.state.cielo) history.back(); else cerrar(); };
    $("cielo-buscar").onclick = () => panel($("cielo-buscador").hidden ? "cielo-buscador" : null);
    $("cielo-rojo").onclick = () => { const r = $("pantalla-cielo").classList.toggle("rojo"); $("cielo-rojo").setAttribute("aria-pressed", r); };
    $("cielo-esta-noche").onclick = () => panel($("cielo-noche").hidden ? "cielo-noche" : null);
    $("cielo-aviso").onclick = () => { $("cielo-aviso").hidden = true; };
    $("cielo-texto").oninput = buscar;
    $("cielo-gps").onclick = ubicar;
    $("cielo-apuntar").onclick = () => { if (apunta) soltar(); else apuntar(true); };
    $("cielo-ajustar").onclick = () => ajustar(!ajustando);
    $("cielo-sin-ajuste").onclick = () => { desvio = 0; pintar(); };
    document.addEventListener("visibilitychange", () => { if (apunta && !document.hidden) despierta(); });
    $("cielo-ahora").onclick = () => ponerHora(new Date(), true);
    $("cielo-menos").onclick = () => ponerHora(new Date(+t - HORA));
    $("cielo-mas").onclick = () => ponerHora(new Date(+t + HORA));
    $("cielo-hora").onchange = () => ponerHora(new Date($("cielo-hora").value));
    $("cielo-ficha-cerrar").onclick = () => elegir(null);
    for (const b of document.querySelectorAll("[data-cierra]")) b.onclick = () => panel(null);
  }
  const debajo = () => document.querySelectorAll("body > header, body > main:not(#pantalla-cielo), body > footer");
  // punto: {lat, lon, txt}; sin él, el último usado y, si no hay, se pide la ubicación
  async function abrir(punto, apilar = true) {
    if (abierto) return;
    preparar(); abierto = true;
    $("pantalla-cielo").hidden = false; for (const e of debajo()) e.inert = true;
    const tema = document.querySelector('meta[name="theme-color"]'); colorTema = tema.content; tema.content = "#05080f";
    desvio = 0; apuntar(false);                              // antes de cualquier espera: el iPhone solo da el permiso dentro del toque
    if (apilar) history.pushState({ cielo: 1 }, "", "#cielo");
    $("cielo-datos").textContent = "Cargando las estrellas…";
    try { await cargar(); } catch (e) { if (abierto) avisar(`No se ha podido abrir el cielo (${e.message}). Prueba otra vez con cobertura.`); return; }
    if (!abierto) return;
    let g = null; try { g = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) {}
    const hayG = g && isFinite(g.lat) && isFinite(g.lon) && g.lat !== null && g.lon !== null;
    ponerLugar(punto || (hayG ? { lat: g.lat, lon: g.lon, txt: "Último lugar" } : { lat: 40.2, lon: -3.7, txt: "Centro de España", defecto: true }));
    sel = null; panel(null); ficha(); medir(); ponerHora(new Date(), true);
    clearInterval(reloj); reloj = setInterval(() => { if (enVivo && !document.hidden && document.activeElement !== $("cielo-hora")) { t = new Date(); calcular(); cabecera(); pintar(); } }, 20000);
    if (!punto) ubicar();
  }
  function cerrar() {
    soltar(); abierto = false; clearInterval(reloj); cancelAnimationFrame(anim);
    $("pantalla-cielo").hidden = true; for (const e of debajo()) e.inert = false;
    document.querySelector('meta[name="theme-color"]').content = colorTema;
  }
  window.addEventListener("popstate", e => {
    if (e.state && e.state.cielo) { e.stopImmediatePropagation(); abrir(null, false); }
    else if (abierto) { e.stopImmediatePropagation(); cerrar(); }
  });
  return { abrir, estado: () => ({ az, alt, fov, sel, t, lugar, solAlt, astros, abierto, apunta, desvio, calidad }) };
})();
