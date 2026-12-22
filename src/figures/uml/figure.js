// @ts-check
// Figura de los ejercicios con un diagrama UML (campo `figura` del enunciado y de las opciones de
// test), escrito como los del temario:
//
//   figura: { diagrama: { tipo: …, … } }
//
// Una asignatura que solo tiene diagramas usa este módulo tal cual en la opción `figures` de
// `defineSubject`; una que tiene más figuras llama a `drawDiagramFigure` desde el suyo. Los colores
// están en `styles/uml.css`, que la asignatura carga en `customCss`.
import { drawDiagram } from './draw.js';

/** El HTML de un diagrama como figura. @param {any} diagram @param {'es' | 'en'} lang */
export function drawDiagramFigure(diagram, lang) {
	const { svg } = drawDiagram(diagram, lang);
	return `<div class="figura" tabindex="0" role="group" aria-label="${lang === 'en' ? 'Diagram' : 'Diagrama'}">${svg}</div>`;
}

/** @param {any} figure @param {{ lang: 'es' | 'en'; where: string }} options */
export default function draw(figure, { lang, where }) {
	if (figure?.diagrama) return drawDiagramFigure(figure.diagrama, lang);
	throw new Error(`${where}: la figura no es un diagrama ({ diagrama: … }).`);
}
