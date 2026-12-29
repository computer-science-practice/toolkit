// @ts-check
// Figuras de los ejercicios de una asignatura de inteligencia artificial: un diagrama (`{ diagrama: … }`) o cualquiera de las comunes
// (`{ grafica: … }`, `{ escena: … }`…).
import common from '../../figures/index.js';
import { drawDiagramFigure } from '../../figures/uml/figure.js';

/** @param {any} figure @param {{ lang: 'es' | 'en'; where: string }} options */
export default function draw(figure, options) {
	return figure?.diagrama ? drawDiagramFigure(figure.diagrama, options.lang) : common(figure, options);
}
