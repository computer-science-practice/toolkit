// @ts-check
// Figuras de inteligencia artificial dibujadas al compilar, por el mismo camino que los diagramas de UML (`<Diagrama>`, la
// colección `diagramas` y `figura: { diagrama: … }`). Los colores, en `styles/ai.css` (con `styles/physics.css`, del que toman el
// lienzo) y, para los mapas, en `styles/grafos.css`.
import { dibujarGrafo } from '../../figures/grafos/dibujo.js';
import { drawBoard } from './board.js';
import { drawConcepts } from './concepts.js';
import { drawNet } from './net.js';
import { drawTree } from './tree.js';

/** Un grafo de `figures/grafos`: solo su SVG, dentro de su clase. @param {any} d @param {'es' | 'en'} lang */
function drawMap({ tipo, ...d }, lang) {
	const bilingual = (/** @type {any} */ v) => (typeof v === 'string' && v.includes('|') ? { es: v.split('|')[0], en: v.split('|')[1] } : v);
	const labels = d.etiquetas && Object.fromEntries(Object.entries(d.etiquetas).map(([k, v]) => [k, bilingual(v)]));
	const html = dibujarGrafo({ ...d, etiquetas: labels, descripcion: bilingual(d.descripcion) }, lang);
	const svg = html.slice(html.indexOf('<svg'), html.indexOf('</svg>') + 6);
	const [, , width, height] = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 0 0').split(' ').map(Number);
	const text = (/aria-label="([^"]*)"/.exec(svg)?.[1] ?? '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
	return { svg: `<div class="grafo">${svg}</div>`, text, width, height };
}

const DRAW = /** @type {Record<string, (diagram: any, lang: 'es' | 'en') => { svg: string; text: string; width: number; height: number }>} */ ({
	arbol: (d, lang) => drawTree(d, lang),
	tablero: drawBoard,
	neuronal: drawNet,
	conceptos: drawConcepts,
	mapa: drawMap,
	recorrido: () => {
		throw new Error('Un recorrido se pone con <Recorrido>, no con <Diagrama>.');
	},
});

export const AI_TYPES = Object.keys(DRAW);

/** @param {any} diagram @param {'es' | 'en'} lang */
export const drawAiFigure = (diagram, lang) => DRAW[diagram.tipo](diagram, lang);
