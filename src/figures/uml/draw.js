// @ts-check
// Un diagrama de UML de cualquier tipo: elige el dibujo por su `tipo` (sin él, de clases).
import { drawActivities } from './activities.js';
import { drawDiagram as drawClasses } from './classes.js';
import { drawUseCases } from './usecases.js';

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 * @returns {{ svg: string; text: string; width: number; height: number }}
 */
export function drawDiagram(diagram, lang) {
	if (diagram.tipo === 'casos-de-uso') return drawUseCases(diagram, lang);
	if (diagram.tipo === 'actividades' || diagram.tipo === 'estados') return drawActivities(diagram, lang);
	return drawClasses(diagram, lang);
}
