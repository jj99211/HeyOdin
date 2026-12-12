#!/bin/bash
# Genera movil/odingeo.png (256 px, portada y créditos) y movil/icono-192.png e icono-512.png (instalación) a partir
# del logo original, ../logos/logo-venb-odin.svg (icono de VenB móvil con Odín), con Google Chrome sin ventana.
set -euo pipefail
RAIZ="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
SVG="$RAIZ/../logos/logo-venb-odin.svg"
for par in "odingeo 256" "icono-192 192" "icono-512 512"; do
  set -- $par
  google-chrome --headless=new --disable-gpu --hide-scrollbars --window-size=128,128 --force-device-scale-factor=$(python3 -c "print($2/128)") \
    --screenshot="$RAIZ/movil/$1.png" "file://$SVG" 2>/dev/null
done
ls -la "$RAIZ"/movil/odingeo.png "$RAIZ"/movil/icono-*.png
