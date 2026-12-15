#!/bin/bash
# Genera movil/heyodin.png (256 px, portada y créditos) a partir de ../logos/logo-heyodin.svg (lupa con Odín sobre el mapa)
# y movil/icono-192.png e icono-512.png (instalación, maskable) a partir de ../logos/logo-heyodin-icono.svg, con Google
# Chrome sin ventana. Los dos SVG salen de ../logos/_scripts/logos_lupa.py.
set -euo pipefail
RAIZ="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
for par in "heyodin 256 logo-heyodin" "icono-192 192 logo-heyodin-icono" "icono-512 512 logo-heyodin-icono"; do
  set -- $par
  SVG="$RAIZ/../logos/$3.svg"
  google-chrome --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 --window-size=128,128 --force-device-scale-factor=$(python3 -c "print($2/128)") \
    --screenshot="$RAIZ/movil/$1.png" "file://$SVG" 2>/dev/null
done
ls -la "$RAIZ"/movil/heyodin.png "$RAIZ"/movil/icono-*.png
