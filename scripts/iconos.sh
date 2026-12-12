#!/bin/bash
# Genera movil/icono-192.png y movil/icono-512.png a partir de movil/odingeo.svg con Google Chrome sin ventana.
set -euo pipefail
RAIZ="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
for t in 192 512; do
  google-chrome --headless=new --disable-gpu --hide-scrollbars --window-size=128,128 --force-device-scale-factor=$(python3 -c "print($t/128)") \
    --screenshot="$RAIZ/movil/icono-$t.png" "file://$RAIZ/movil/odingeo.svg" 2>/dev/null
done
ls -la "$RAIZ"/movil/icono-*.png
