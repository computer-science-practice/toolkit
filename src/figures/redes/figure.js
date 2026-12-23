// @ts-check
// Figuras de los ejercicios de una asignatura de redes (opción `figures` de `defineSubject`):
//
//   figura: { diagrama: { tipo: red, … } }       ← también mensajes, campos o cualquier diagrama de UML
//   figura: { codigo: { es: …, en: … } }          ← un bloque de texto: un mensaje HTTP, una salida de dig
//
// La asignatura carga en `customCss` los estilos: `styles/uml.css`, `styles/redes.css` y, para el
// bloque de texto, `styles/figures.css`.
import figures from '../index.js';
import { drawDiagram } from '../uml/draw.js';

/** @param {any} figure @param {{ lang: 'es' | 'en'; where: string }} options */
export default function draw(figure, { lang, where }) {
	if (figure?.codigo) return figures(figure, { lang, where });
	if (!figure?.diagrama) throw new Error(`${where}: la figura no es un diagrama ({ diagrama: … }) ni un bloque de texto ({ codigo: … }).`);
	try {
		const { svg } = drawDiagram(figure.diagrama, lang);
		return `<div class="figura" tabindex="0" role="group" aria-label="${lang === 'en' ? 'Figure' : 'Figura'}">${svg}</div>`;
	} catch (error) {
		throw new Error(`${where}: ${/** @type {Error} */ (error).message}`);
	}
}
