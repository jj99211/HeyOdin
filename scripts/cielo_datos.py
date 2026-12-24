#!/usr/bin/env python3
"""HeyOdin: genera movil/cielo.json (estrellas, constelaciones y Vía Láctea de «El cielo»).
  scripts/cielo_datos.py CARPETA   → CARPETA tiene bsc5.gz, constellations.json, constellations.lines.json y mw.json
Fuentes:
  - bsc5.gz: Yale Bright Star Catalogue, 5.ª ed. (Hoffleit y Warren, 1991), http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz
  - constellations*.json y mw.json: d3-celestial, © 2015 Olaf Frohn (BSD 3-Clause), carpeta data/ de github.com/ofrohn/d3-celestial
Formato: e = [ar, dec, mag, color, …] de cada estrella, de más a menos brillante (J2000, centésimas de grado; magnitud e
índice B-V en décimas); b = {índice: designación de Bayer}; n = {índice: nombre}; l = {índice: años luz, aproximados};
c = {sigla: [nombre, latín, importancia, ar, dec]}; t = {sigla: [[ar, dec, …], …]} trazos; v = [ar, dec, nivel, …] Vía Láctea (grados)."""
import gzip, json, math, sys
from pathlib import Path

D = Path(sys.argv[1])
SALIDA = Path(__file__).resolve().parent.parent / "movil" / "cielo.json"
GRIEGO = dict(zip("Alp Bet Gam Del Eps Zet Eta The Iot Kap Lam Mu Nu Xi Omi Pi Rho Sig Tau Ups Phi Chi Psi Ome".split(), "αβγδεζηθικλμνξοπρστυφχψω"))
# nombres en español, por número HR del catálogo
NOMBRES = {2491: "Sirio", 2326: "Canopo", 5340: "Arturo", 5459: "Rigil Kentaurus", 7001: "Vega", 1708: "Capella", 1713: "Rigel",
    2943: "Proción", 472: "Achernar", 2061: "Betelgeuse", 5267: "Hadar", 7557: "Altair", 1457: "Aldebarán", 6134: "Antares", 5056: "Espiga",
    2990: "Pólux", 8728: "Fomalhaut", 4853: "Mimosa", 7924: "Deneb", 4730: "Acrux", 3982: "Régulo", 2618: "Adhara", 4763: "Gacrux",
    6527: "Shaula", 1790: "Bellatrix", 1791: "Elnath", 3685: "Miaplacidus", 1903: "Alnilam", 8425: "Alnair", 4905: "Alioth", 1017: "Mirfak",
    4301: "Dubhe", 2693: "Wezen", 6879: "Kaus Australis", 3307: "Avior", 5191: "Alkaid", 6553: "Sargas", 2088: "Menkalinan", 6217: "Atria",
    2421: "Alhena", 7790: "Peacock", 2294: "Mirzam", 2891: "Cástor", 3748: "Alfard", 617: "Hamal", 424: "Estrella Polar", 7121: "Nunki",
    188: "Diphda", 1948: "Alnitak", 15: "Alpheratz", 337: "Mirach", 2004: "Saiph", 5288: "Menkent", 5563: "Kochab", 6556: "Rasalhague",
    936: "Algol", 4534: "Denébola", 7796: "Sadr", 3634: "Suhail", 168: "Schedar", 1852: "Mintaka", 5793: "Alphecca", 6705: "Eltanin",
    3165: "Naos", 603: "Almach", 21: "Caph", 5054: "Mizar", 5953: "Dschubba", 4295: "Merak", 99: "Ankaa", 8308: "Enif", 8775: "Scheat",
    6378: "Sabik", 4554: "Phecda", 8162: "Alderamín", 2827: "Aludra", 7949: "Aljanah", 8781: "Markab", 911: "Menkar", 4357: "Zosma",
    1865: "Arneb", 4662: "Gienah", 7194: "Ascella", 4057: "Algieba", 5685: "Zubeneschamali", 5984: "Acrab", 553: "Sheratan", 1956: "Phact",
    4786: "Kraz", 5854: "Unukalhai", 403: "Ruchbah", 5235: "Muphrid", 6508: "Lesath", 6859: "Kaus Media", 7525: "Tarazed",
    5531: "Zubenelgenubi", 1899: "Hatysa", 6148: "Kornephoros", 6603: "Cebalrai", 1666: "Cursa", 6536: "Rastaban", 6913: "Kaus Borealis",
    39: "Algenib", 4932: "Vendimiadora", 1829: "Nihal", 1165: "Alcíone", 8322: "Deneb Algedi", 2286: "Tejat", 2845: "Gomeisa",
    4915: "Cor Caroli", 8232: "Sadalsuud", 1231: "Zaurak", 4757: "Algorab", 8414: "Sadalmelik", 2473: "Mebsuta", 6746: "Alnasl",
    5435: "Seginus", 681: "Mira", 5735: "Pherkad", 7417: "Albireo", 7776: "Dabih", 3569: "Talitha", 8974: "Errai", 8238: "Alfirk",
    7178: "Sulafat", 4660: "Megrez", 542: "Segin", 7106: "Sheliak", 6406: "Rasalgethi", 1879: "Meissa", 4825: "Porrima", 5291: "Thuban",
    5062: "Alcor", 1178: "Atlas", 1142: "Electra", 1149: "Maya", 1156: "Mérope", 1145: "Taygeta", 8316: "Estrella Granate"}
LUZ = {2491: 8.6, 2326: 310, 5340: 37, 5459: 4.4, 7001: 25, 1708: 43, 1713: 860, 2943: 11.5, 2061: 550, 7557: 17, 1457: 65, 6134: 550,
       5056: 250, 2990: 34, 8728: 25, 7924: 2600, 3982: 79, 2891: 51, 424: 430, 5054: 83}
CONST = {"And": "Andrómeda", "Ant": "Máquina Neumática", "Aps": "Ave del Paraíso", "Aqr": "Acuario", "Aql": "Águila", "Ara": "Altar", "Ari": "Aries",
    "Aur": "Auriga", "Boo": "Boyero", "Cae": "Cincel", "Cam": "Jirafa", "Cnc": "Cáncer", "CVn": "Perros de Caza", "CMa": "Can Mayor",
    "CMi": "Can Menor", "Cap": "Capricornio", "Car": "Quilla", "Cas": "Casiopea", "Cen": "Centauro", "Cep": "Cefeo", "Cet": "Ballena",
    "Cha": "Camaleón", "Cir": "Compás", "Col": "Paloma", "Com": "Cabellera de Berenice", "CrA": "Corona Austral", "CrB": "Corona Boreal",
    "Crv": "Cuervo", "Crt": "Copa", "Cru": "Cruz del Sur", "Cyg": "Cisne", "Del": "Delfín", "Dor": "Dorada", "Dra": "Dragón", "Equ": "Caballo Menor",
    "Eri": "Erídano", "For": "Horno", "Gem": "Géminis", "Gru": "Grulla", "Her": "Hércules", "Hor": "Reloj", "Hya": "Hidra", "Hyi": "Hidra Macho",
    "Ind": "Indio", "Lac": "Lagarto", "Leo": "Leo", "LMi": "León Menor", "Lep": "Liebre", "Lib": "Libra", "Lup": "Lobo", "Lyn": "Lince",
    "Lyr": "Lira", "Men": "Mesa", "Mic": "Microscopio", "Mon": "Unicornio", "Mus": "Mosca", "Nor": "Escuadra", "Oct": "Octante", "Oph": "Ofiuco",
    "Ori": "Orión", "Pav": "Pavo", "Peg": "Pegaso", "Per": "Perseo", "Phe": "Fénix", "Pic": "Pintor", "Psc": "Piscis", "PsA": "Pez Austral",
    "Pup": "Popa", "Pyx": "Brújula", "Ret": "Retículo", "Sge": "Flecha", "Sgr": "Sagitario", "Sco": "Escorpio", "Scl": "Escultor", "Sct": "Escudo",
    "Ser": "Serpiente", "Sex": "Sextante", "Tau": "Tauro", "Tel": "Telescopio", "Tri": "Triángulo", "TrA": "Triángulo Austral", "Tuc": "Tucán",
    "UMa": "Osa Mayor", "UMi": "Osa Menor", "Vel": "Velas", "Vir": "Virgo", "Vol": "Pez Volador", "Vul": "Zorra"}

# ---------- estrellas hasta la magnitud 6,5 (el límite a simple vista en un cielo muy oscuro)
est = []
for l in gzip.open(D / "bsc5.gz"):
    l = l.decode("latin1").rstrip("\n").ljust(197)
    if not l[75:83].strip() or not l[102:107].strip():
        continue                                        # novas y objetos retirados del catálogo
    ar = 15 * (int(l[75:77]) + int(l[77:79]) / 60 + float(l[79:83]) / 3600)
    dec = (int(l[84:86]) + int(l[86:88]) / 60 + int(l[88:90]) / 3600) * (-1 if l[83] == "-" else 1)
    mag, hr = float(l[102:107]), int(l[0:4])
    if mag > 6.5 and hr not in NOMBRES:
        continue
    g = GRIEGO.get(l[7:10].strip())
    est.append((mag, hr, ar, dec, float(l[109:114].strip() or 0.4), g + l[10].strip() + " " + l[11:14] if g else ""))
est.sort()
e, b, n, luz = [], {}, {}, {}
for i, (mag, hr, ar, dec, bv, bayer) in enumerate(est):
    e += [round(ar * 100), round(dec * 100), round(mag * 10), round(bv * 10)]
    if bayer: b[i] = bayer
    if hr in NOMBRES: n[i] = NOMBRES[hr]
    if hr in LUZ: luz[i] = LUZ[hr]
assert len(n) == len(NOMBRES), set(NOMBRES) - {x[1] for x in est}

# ---------- constelaciones
c, t = {}, {}
for f in json.load(open(D / "constellations.json"))["features"]:
    p, (x, y) = f["properties"], f["geometry"]["coordinates"]
    if f["id"] not in c:                                # la Serpiente tiene dos partes: el rótulo, en la primera
        c[f["id"]] = [CONST[f["id"]], p["la"].replace("\u2005", " ").replace("Maior", "Major").strip(), int(p["rank"]), round(x % 360, 1), round(y, 1)]
assert len(c) == 88
for f in json.load(open(D / "constellations.lines.json"))["features"]:
    t.setdefault(f["id"], []).extend([[round(v, 2) for x, y in tr for v in (x % 360, y)] for tr in f["geometry"]["coordinates"]])
assert set(t) == set(c), set(t) ^ set(c)

# ---------- Vía Láctea: puntos repartidos con su nivel (cuántos de los 5 contornos los contienen). En coordenadas galácticas
# basta contar los bordes que hay entre el punto y el polo norte galáctico, que queda fuera de todos los contornos.
R = math.radians
def galacticas(ar, dec):
    a, d, ap, dp = R(ar), R(dec), R(192.85948), R(27.12825)
    sb = math.sin(dp) * math.sin(d) + math.cos(dp) * math.cos(d) * math.cos(a - ap)
    l_ = R(122.93192) - math.atan2(math.cos(d) * math.sin(a - ap), math.cos(dp) * math.sin(d) - math.sin(dp) * math.cos(d) * math.cos(a - ap))
    return math.degrees(l_) % 360, math.degrees(math.asin(sb))
bordes = []
for f in json.load(open(D / "mw.json"))["features"]:
    s = []
    for pol in f["geometry"]["coordinates"]:
        for an in pol:
            P = [galacticas(*q) for q in an]
            for (l1, b1), (l2, b2) in zip(P, P[1:] + P[:1]):
                if abs(l1 - l2) > 180:                  # cruza l = 0
                    if l1 < l2: l1 += 360
                    else: l2 += 360
                s.append((l1, b1, l2, b2))
    bordes.append(s)
def dentro(s, l, bb):
    k = 0
    for l1, b1, l2, b2 in s:
        for L in (l, l + 360):
            if (l1 > L) != (l2 > L) and b1 + (L - l1) / (l2 - l1) * (b2 - b1) > bb: k += 1
    return k % 2
v, N = [], 9000                                         # espiral de Fibonacci: un punto cada 2 grados, más o menos
for i in range(N):
    dec = math.degrees(math.asin(1 - 2 * (i + .5) / N)); ar = (i * 137.50776405) % 360
    l, bb = galacticas(ar, dec)
    if abs(bb) > 45: continue
    k = sum(dentro(s, l, bb) for s in bordes)
    if k: v += [round(ar), round(dec), k]

SALIDA.write_text(json.dumps({"e": e, "b": b, "n": n, "l": luz, "c": c, "t": t, "v": v}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"{SALIDA}: {len(est)} estrellas, {len(n)} con nombre, {len(c)} constelaciones, {len(v) // 3} puntos de la Vía Láctea, {SALIDA.stat().st_size // 1024} KB")
