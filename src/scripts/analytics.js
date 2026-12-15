// @ts-check
/**
 * Estadísticas de visitas: este archivo es todo el seguimiento de la web. Lo importan la portada y
 * todas las asignaturas, y no hay ningún otro.
 *
 * Solo carga Cloudflare Web Analytics, que cuenta las páginas vistas, desde qué web se llega, el
 * país, el navegador, el tipo de dispositivo y lo que tarda en cargar la página. No usa cookies ni
 * guarda nada en el navegador. Aquí no se le envía nada más: ni respuestas, ni notas, ni
 * preferencias.
 *
 * Cómo funciona: https://developers.cloudflare.com/web-analytics/
 */
import { SITE } from '../project.js';

/** Identifica la web en Cloudflare. Es público: no da acceso a las estadísticas. */
const TOKEN = '8381467cfe8946628d95bd7e4d39fef9';

// Solo en la web publicada: en local y en las comprobaciones automáticas no se carga.
if (location.origin === SITE) {
	const script = document.createElement('script');
	script.type = 'module';
	script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
	script.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
	document.head.append(script);
}
