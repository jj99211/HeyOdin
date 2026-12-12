#!/bin/bash
# OdinGeo: hace el ZIP para subir al blog y comprueba lo publicado (como DragonFly móvil).
#   scripts/movil.sh           → ../OdinGeo-X.YZ.zip con la carpeta odingeo/ (se extrae en /uploads/ del blog)
#   scripts/movil.sh comprobar → compara cada fichero publicado en https://www.vivirenbici.es/uploads/odingeo/ con el ZIP
#   scripts/movil.sh local     → sirve la app en http://localhost:8869/odingeo/ para probarla en Chrome
# X.YZ es el fichero VERSION: va en sw.js (los móviles se actualizan solos cuando cambia) y al pie de la app.
set -euo pipefail
RAIZ="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
V="$(tr -d ' \n' < "$RAIZ/VERSION")"
ZIP="$RAIZ/../OdinGeo-$V.zip"
URL="https://www.vivirenbici.es/uploads/odingeo"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir "$TMP/odingeo"
cp -a "$RAIZ/movil/." "$TMP/odingeo/"
for f in sw.js index.html; do python3 -c "import sys;p=sys.argv[1];s=open(p).read().replace('__VERSION__',sys.argv[2]);open(p,'w').write(s)" "$TMP/odingeo/$f" "$V"; done
case "${1:-}" in
comprobar)
    mal=0
    for f in "$TMP"/odingeo/* "$TMP"/odingeo/.htaccess; do
        n="$(basename "$f")"
        case "$n" in *.txt) echo "(sin comprobar: $n; el servidor no sirve .txt)"; continue;; .htaccess) curl -fsSI "$URL/" >/dev/null && echo "responde $URL/"; continue;; esac
        r="$(curl -fsS "$URL/$n" | md5sum | cut -c1-32 || true)"
        l="$(md5sum < "$f" | cut -c1-32)"
        if [ "$r" = "$l" ]; then echo "igual   $n"; else echo "DISTINTO $n"; mal=1; fi
    done
    [ $mal = 0 ] && echo "Publicada la $V: todo igual." || { echo "Hay diferencias." >&2; exit 1; }
    exit 0;;
local)
    echo "http://localhost:8869/odingeo/  (Ctrl+C para parar)"
    cd "$TMP" && exec python3 -m http.server 8869 --bind 127.0.0.1;;
esac
rm -f "$ZIP"
(cd "$TMP" && zip -qr "$ZIP" odingeo)
echo "$ZIP"
unzip -l "$ZIP" | tail -n +4 | head -n -2
