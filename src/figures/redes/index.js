// @ts-check
// Figuras de redes dibujadas al compilar, como los diagramas de UML y por el mismo camino (`<Diagrama>`,
// la colección `diagramas` y el campo `figura: { diagrama: … }` de los ejercicios): esquemas de red
// (`red.js`), mensajes en el tiempo (`mensajes.js`) y filas de campos (`campos.js`). Cómo se escriben,
// en `schema.js`; los colores, en `styles/redes.css`, que la asignatura carga en `customCss` junto a
// `styles/uml.css`.
//
// En los ejercicios caben 560 px de ancho: unas tres columnas de equipos o de mensajes.
import { drawFields } from './campos.js';
import { drawMessages } from './mensajes.js';
import { drawNetwork } from './red.js';

export { networkFigureSchema } from './schema.js';

export const NETWORK_TYPES = ['red', 'mensajes', 'campos'];

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 * @returns {{ svg: string; text: string; width: number; height: number }}
 */
export function drawNetworkFigure(diagram, lang) {
	if (diagram.tipo === 'red') return drawNetwork(diagram, lang);
	if (diagram.tipo === 'mensajes') return drawMessages(diagram, lang);
	if (diagram.tipo === 'campos') return drawFields(diagram, lang);
	throw new Error(`Figura de redes: tipo desconocido (${diagram.tipo}).`);
}
