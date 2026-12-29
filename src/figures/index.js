// @ts-check
// Figuras de los ejercicios (campo `figura` del enunciado y de las opciones de test): gráficas en el
// plano, `figura: { grafica: { … } }`; escenas en el espacio, `figura: { escena: { … } }` (ver
// `scene.js`); barras, histogramas, diagramas de caja, árboles y diagramas de Venn, `figura: { datos: { … } }`
// (ver `data.js`); grafos, `figura: { grafo: { … } }` o varios juntos, `figura: { grafos: [{ … }, { … }] }` (ver
// `grafos/dibujo.js`), y pseudocódigo, `figura: { codigo: { es: …, en: … } }`. Las gráficas, con las mismas opciones que `Grafica.astro` (ver
// `graph.js`), las funciones escritas como en la calculadora y los textos en los dos idiomas:
//
//   figura:
//     grafica:
//       descripcion: { es: Parábola con vértice en (1, −2)., en: Parabola with vertex at (1, −2). }
//       x: [-3, 5]
//       y: [-3, 6]
//       curvas: [{ f: (x - 1)^2 - 2 }]
import { dibujarDatos } from './data.js';
import { dibujarGrafica } from './graph.js';
import { dibujarGrafo } from './grafos/dibujo.js';
import { dibujarEscena } from './scene.js';

/** Cambia cada `{ es, en }` por el texto del idioma. */
function enIdioma(/** @type {any} */ value, /** @type {'es' | 'en'} */ lang) {
	if (Array.isArray(value)) return value.map((item) => enIdioma(item, lang));
	if (value && typeof value === 'object') {
		const keys = Object.keys(value);
		if (keys.length === 2 && keys.includes('es') && keys.includes('en')) return value[lang];
		return Object.fromEntries(keys.map((key) => [key, enIdioma(value[key], lang)]));
	}
	return value;
}

/**
 * @param {any} figura
 * @param {{ lang: 'es' | 'en'; where: string }} options
 */
export default function figura(figura, { lang, where }) {
	if (figura?.codigo) {
		const texto = figura.codigo[lang];
		if (!texto) throw new Error(`${where}: falta el pseudocódigo en "${lang}".`);
		return `<pre class="pseudocodigo not-content"><code>${texto.trimEnd().replace(/&/g, '&amp;').replace(/</g, '&lt;')}</code></pre>`;
	}
	const grafos = figura?.grafos ?? (figura?.grafo && [figura.grafo]);
	if (!figura?.grafica && !figura?.escena && !figura?.datos && !grafos) throw new Error(`${where}: la figura no es una gráfica ({ grafica: … }), una escena ({ escena: … }), una figura de datos ({ datos: … }), un grafo ({ grafo: … } o { grafos: […] }) ni pseudocódigo ({ codigo: … }).`);
	try {
		if (grafos) {
			const dibujos = grafos.map((/** @type {any} */ grafo) => dibujarGrafo(grafo, lang)).join('');
			return grafos.length > 1 ? `<div class="grafos not-content">${dibujos}</div>` : dibujos;
		}
		if (figura.datos) return dibujarDatos(enIdioma(figura.datos, lang));
		if (figura.escena) return dibujarEscena(enIdioma(figura.escena, lang));
		return dibujarGrafica(enIdioma(figura.grafica, lang), lang);
	} catch (error) {
		throw new Error(`${where}: ${/** @type {Error} */ (error).message}`);
	}
}
