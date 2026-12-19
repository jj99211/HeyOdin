# HeyOdin

Servicios para el viajero (dormir, comer, agua, bici, transporte, salud…) y lugares que ver a lo largo de una ruta o alrededor de un punto, también sin cobertura.

HeyOdin es una aplicación web para el móvil (PWA), hermana de [VenB](https://github.com/jj99211/VenB) y de [DragonFly](https://github.com/jj99211/DragonFly). Abre un GPX o una ruta de VenB móvil, descarga de OpenStreetMap los servicios cercanos al track y los guarda en el móvil. Sin ruta, «Buscar aquí» descarga los servicios y un mapa detallado de unos 5 km alrededor de un punto. **La información es orientativa**: los datos de OpenStreetMap pueden faltar o estar desactualizados.

- Código: `movil/` (`app.js`, interfaz; `servicios.js`, categorías, Overpass y horarios).
- ZIP para el blog: `scripts/movil.sh`; prueba local: `scripts/movil.sh local`.
- Servidor propio de Overpass (opcional): se configura en la portada, «Servidor de OpenStreetMap». HTTPS, o `http://127.0.0.1:<puerto>` si está en el mismo ordenador, o `http://<IP privada>:<puerto>` si está en otro de la red local (Chrome pide permiso). Se usa el primero si responde; si no, los públicos. Con `scripts/movil.sh local` se usa por defecto `http://127.0.0.1:8890/api/interpreter`.
- [Cambios](CAMBIOS.md)

## Licencia

HeyOdin © José A. Jiménez ([vivirenbici.es](https://www.vivirenbici.es)). Código e icono bajo [Creative Commons BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es): ver [LICENSE.md](LICENSE.md) y el texto legal en [LICENSE](LICENSE). Los datos de OpenStreetMap (ODbL), IGN, Natural Earth y GeoNames tienen sus propias licencias. Leaflet: BSD 2-Clause (`movil/LEAFLET-LICENSE.txt`).
