// @ts-check
// Figuras de los ejercicios de una asignatura de empresa (opción `figures` de `defineSubject`):
//
//   figura: { diagrama: { tipo: lienzo, … } }   ← las figuras de `figures/empresa`
//   figura: { grafica: { … } }                  ← una gráfica en el plano (`figures/graph.js`)
//   figura: { codigo: { es: …, en: … } }         ← un bloque de texto
//
// La asignatura carga en `customCss` los estilos: `styles/uml.css`, `styles/empresa.css` y
// `styles/figures.css`.
import figures from '../index.js';
import { drawDiagram } from '../uml/draw.js';

/** @param {any} figure @param {{ lang: 'es' | 'en'; where: string }} options */
export default function draw(figure, { lang, where }) {
	if (!figure?.diagrama) return figures(figure, { lang, where });
	try {
		const { svg } = drawDiagram(figure.diagrama, lang);
		return `<div class="figura" tabindex="0" role="group" aria-label="${lang === 'en' ? 'Figure' : 'Figura'}">${svg}</div>`;
	} catch (error) {
		throw new Error(`${where}: ${/** @type {Error} */ (error).message}`);
	}
}
