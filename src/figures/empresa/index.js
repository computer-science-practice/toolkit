// @ts-check
// Figuras de una asignatura de empresa dibujadas al compilar, como los diagramas de UML y por el mismo
// camino (`<Diagrama>`, la colección `diagramas` y el campo `figura: { diagrama: … }` de los ejercicios):
// el lienzo del modelo de negocio y el Lean Canvas (`lienzo.js`), y el embudo de conversión y el de mercado
// (`embudo.js`). Cómo se escriben, en `schema.js`; los
// colores, en `styles/empresa.css`, que la asignatura carga en `customCss` junto a `styles/uml.css`.
//
// En los ejercicios caben 560 px de ancho.
import { drawFunnel } from './embudo.js';
import { drawCanvas } from './lienzo.js';

export { businessFigureSchema } from './schema.js';

export const BUSINESS_TYPES = ['lienzo', 'embudo'];

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 * @returns {{ svg: string; text: string; width: number; height: number }}
 */
export function drawBusinessFigure(diagram, lang) {
	if (diagram.tipo === 'lienzo') return drawCanvas(diagram, lang);
	if (diagram.tipo === 'embudo') return drawFunnel(diagram, lang);
	throw new Error(`Figura de empresa: tipo desconocido (${diagram.tipo}).`);
}
