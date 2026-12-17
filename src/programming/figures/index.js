// @ts-check
// Figuras de los ejercicios (campo `figura` del enunciado y de las opciones de test):
//
//   figura: { flujo: [{ entrada: { es: …, en: … } }, …] }              ← ver `flow.js`
//   figura: { codigo: { lenguaje: c, es: …, en: … } }                  ← lenguaje: pseudocodigo o c
//   figura: { llamadas: { lenguaje: c, es: …, en: …, resalta: … } }    ← las demás opciones, en `calls.js`
//   figura: { pasos: { lenguaje: c, es: …, en: …, tamanos: [4, 8] } }  ← las demás opciones, en `steps.js`
//   figura: { crecimiento: { hasta: 20, programas: [{ lenguaje: c, es: …, en: …, etiqueta: … }] } }
import '../styles/codigo.css';
import '../styles/figuras.css';
import { LANGUAGES } from '../exercises/check.js';
import { highlightLines } from '../language/highlight.js';
import * as interpreter from '../language/index.js';
import { drawCalls } from './calls.js';
import { drawFlow } from './flow.js';
import { drawGrowth, drawSteps } from './steps.js';

/** Un programa coloreado, sin poder cambiarlo. @param {string} source @param {keyof typeof LANGUAGES} language */
export const drawCode = (source, language) =>
	`<pre class="codigo codigo-suelto not-content"><code>${highlightLines(source.trimEnd(), LANGUAGES[language]).join('\n')}</code></pre>`;

/** @param {any} figure @param {{ lang: 'es' | 'en'; where: string }} options */
export default function draw(figure, { lang, where }) {
	if (figure?.flujo) return drawFlow(figure.flujo, lang);
	if (figure?.crecimiento) {
		const { programas, ...options } = figure.crecimiento;
		const series = programas.map((/** @type {any} */ { lenguaje, es, en, ...rest }) => {
			const source = { es, en }[lang];
			if (!source || !(lenguaje in LANGUAGES)) throw new Error(`${where}: a un programa de la gráfica le falta "lenguaje", "es" o "en".`);
			return { source, language: LANGUAGES[/** @type {keyof typeof LANGUAGES} */ (lenguaje)], ...rest };
		});
		return drawGrowth(series, lang, options);
	}
	const { lenguaje, [lang]: source, es, en, ...options } = figure?.codigo ?? figure?.llamadas ?? figure?.pasos ?? {};
	if (!source || !(lenguaje in LANGUAGES)) throw new Error(`${where}: la figura no es un diagrama ({ flujo: … }), ni un programa ({ codigo: { lenguaje, es, en } }), ni un árbol de llamadas ({ llamadas: { lenguaje, es, en } }), ni un recuento de pasos ({ pasos: … } o { crecimiento: … }).`);
	if (figure.llamadas) return drawCalls(source, LANGUAGES[/** @type {keyof typeof LANGUAGES} */ (lenguaje)], lang, options, interpreter);
	if (figure.pasos) return drawSteps(source, LANGUAGES[/** @type {keyof typeof LANGUAGES} */ (lenguaje)], lang, options);
	return drawCode(source, lenguaje);
}
