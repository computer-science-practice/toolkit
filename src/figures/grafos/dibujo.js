// @ts-check
// Dibuja un grafo como SVG al compilar: el navegador no ejecuta nada. Los vértices van en posiciones
// fijas, escritas en los datos (ver `grafo.js`), para que el dibujo sea limpio y siempre el mismo.
//
// Además de `vertices`, `aristas` y `dirigido`:
// - `resaltar`: aristas con trazo grueso (un camino, un árbol…), escritas como en `aristas`.
// - `marcar`: vértices rellenos, separados por espacios.
// - `etiquetas`: texto pequeño junto a un vértice ({ A: '0' }), para distancias, colores u orden.
// - `heuristica`: un número dentro del vértice, debajo de su nombre ({ A: 7 }): la estimación de lo que
//   falta hasta el objetivo.
// - `pesosEn`: a qué altura de la arista va su peso ({ 'A-B': 0.33 }), si por el centro pasa otra.
// - `pie`: texto bajo el dibujo, con fórmulas entre dólares. Textos: `{ es, en }` o uno solo.
// - `descripcion`: frase inicial para quien no ve el dibujo. La lista de vértices y aristas se
//   añade siempre sola.
import { renderMathText } from '../../math/index.js';
import { leerAristas, leerGrafo } from './grafo.js';

const PASO = 78;
const RADIO = 17;
const MARGEN = 34;

const TEXTOS = {
	es: { grafo: 'Grafo', dirigido: 'Grafo dirigido', vertices: 'Vértices', aristas: 'Aristas', arcos: 'Arcos', ninguna: 'ninguna', peso: 'peso', resaltadas: 'Resaltadas', marcados: 'Vértices marcados', etiquetas: 'Etiquetas', heuristica: 'Heurística', a: 'a' },
	en: { grafo: 'Graph', dirigido: 'Directed graph', vertices: 'Vertices', aristas: 'Edges', arcos: 'Arcs', ninguna: 'none', peso: 'weight', resaltadas: 'Highlighted', marcados: 'Marked vertices', etiquetas: 'Labels', heuristica: 'Heuristic', a: 'to' },
};

const escapar = (/** @type {string} */ t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (/** @type {number} */ x) => String(Math.round(x * 100) / 100);
const coma = (/** @type {number} */ x) => String(x).replace('.', ',').replace('-', '−');
let contador = 0;

/**
 * HTML del grafo (`<figure>` con el SVG y el pie).
 * @param {any} datos
 * @param {'es' | 'en'} lang
 */
export function dibujarGrafo(datos, lang) {
	const { vertices: posiciones, resaltar = '', marcar = '', etiquetas = {}, heuristica = {}, pie, descripcion } = datos;
	const { vertices, aristas, dirigido } = leerGrafo(datos);
	const t = TEXTOS[lang];
	const texto = (/** @type {any} */ v) => (v && typeof v === 'object' ? v[lang] : v);
	const marcados = new Set(marcar.split(/\s+/).filter(Boolean));
	for (const v of marcados) if (!vertices.includes(v)) throw new Error(`se marca "${v}", que no existe`);
	for (const v of [...Object.keys(etiquetas), ...Object.keys(heuristica)]) if (!vertices.includes(v)) throw new Error(`hay un valor para "${v}", que no existe`);

	// Cada arista resaltada gasta una de las del grafo: con aristas repetidas se resalta solo una.
	const pendientes = leerAristas(resaltar);
	const misma = (/** @type {any} */ x, /** @type {any} */ y) => (x.de === y.de && x.a === y.a) || (!dirigido && x.de === y.a && x.a === y.de);
	const gruesas = aristas.map((arista) => {
		const i = pendientes.findIndex((otra) => misma(arista, otra));
		if (i < 0) return false;
		pendientes.splice(i, 1);
		return true;
	});
	if (pendientes.length) throw new Error(`se resalta una arista que no existe: ${pendientes[0].de}-${pendientes[0].a}`);

	const xs = vertices.map((v) => posiciones[v][0]);
	const ys = vertices.map((v) => posiciones[v][1]);
	const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
	const punto = (/** @type {string} */ v) => [MARGEN + (posiciones[v][0] - x0) * PASO, MARGEN + (posiciones[v][1] - y0) * PASO];
	const conLazo = aristas.some(({ de, a }) => de === a) || Object.keys(etiquetas).length > 0;
	const arriba = conLazo ? 22 : 0;
	const ancho = 2 * MARGEN + (Math.max(...xs) - x0) * PASO;
	const alto = 2 * MARGEN + (Math.max(...ys) - y0) * PASO;
	const id = `grafo-${++contador}`;

	/** @type {string[]} */ const lineas = [];
	/** @type {string[]} */ const pesos = [];
	aristas.forEach((arista, i) => {
		const { de, a, peso } = arista;
		const clase = `arista${gruesas[i] ? ' resaltada' : ''}`;
		const flecha = dirigido ? ` marker-end="url(#${id}-${gruesas[i] ? 'r' : 'f'})"` : '';
		const [xa, ya] = punto(de);
		const [xb, yb] = punto(a);
		let medio;
		if (de === a) {
			lineas.push(`<path class="${clase}" d="M${n(xa - 10)} ${n(ya - 12)}C${n(xa - 34)} ${n(ya - 52)} ${n(xa + 34)} ${n(ya - 52)} ${n(xa + 10)} ${n(ya - 12)}"/>`);
			medio = [xa, ya - 42];
		} else {
			// Las aristas entre los mismos dos vértices se separan en arcos.
			const iguales = aristas.map((otra, j) => ({ otra, j })).filter(({ otra }) => (otra.de === de && otra.a === a) || (otra.de === a && otra.a === de));
			const orden = iguales.findIndex(({ j }) => j === i);
			const sentido = de < a ? 1 : -1;
			const curva = (orden - (iguales.length - 1) / 2) * 44 * sentido;
			const largo = Math.hypot(xb - xa, yb - ya);
			const [ux, uy] = [(xb - xa) / largo, (yb - ya) / largo];
			const [cx, cy] = [(xa + xb) / 2 - uy * curva, (ya + yb) / 2 + ux * curva];
			const hacia = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ r) => {
				const d = Math.hypot(cx - px, cy - py);
				return [px + ((cx - px) / d) * r, py + ((cy - py) / d) * r];
			};
			const [sx, sy] = hacia(xa, ya, RADIO);
			const [fx, fy] = hacia(xb, yb, RADIO + (dirigido ? 3 : 0));
			lineas.push(`<path class="${clase}" d="M${n(sx)} ${n(sy)}${curva ? `Q${n(cx)} ${n(cy)}` : 'L'}${curva ? ' ' : ''}${n(fx)} ${n(fy)}"${flecha}/>`);
			medio = [(xa + xb) / 4 + cx / 2, (ya + yb) / 4 + cy / 2];
			// En una cruz, el número va a un tercio de la arista si se pide con `pesosEn`.
			const donde = datos.pesosEn?.[`${de}-${a}`];
			if (donde !== undefined) medio = [xa + (xb - xa) * donde, ya + (yb - ya) * donde];
		}
		if (peso !== undefined) pesos.push(`<text class="peso" x="${n(medio[0])}" y="${n(medio[1])}">${coma(peso)}</text>`);
	});

	// La etiqueta va encima del vértice; si por ahí sale una arista, al hueco más despejado.
	const direccion = (/** @type {string} */ v) => {
		const [x, y] = punto(v);
		const salidas = aristas.filter(({ de, a }) => (de === v) !== (a === v)).map(({ de, a }) => {
			const [x2, y2] = punto(de === v ? a : de);
			return Math.atan2(y2 - y, x2 - x);
		});
		const hueco = (/** @type {number} */ grados) => Math.min(180, ...salidas.map((s) => {
			const d = Math.abs(((s * 180) / Math.PI - grados + 540) % 360 - 180);
			return Math.round(d);
		}));
		if (hueco(-90) >= 45) return -90;
		// Una larga ("1 2 3"), debajo si cabe: en diagonal pisaría el vértice.
		if (String(texto(etiquetas[v]) ?? '').length > 2 && hueco(90) >= 45) return 90;
		return [-45, -135, 90, 45, 135].reduce((mejor, otro) => (hueco(otro) > hueco(mejor) ? otro : mejor), -90);
	};

	const puntos = vertices.map((v) => {
		const [x, y] = punto(v);
		const giro = (direccion(v) * Math.PI) / 180;
		const extra = etiquetas[v] === undefined ? '' : `<text class="etiqueta" x="${n(x + (RADIO + 9) * Math.cos(giro))}" y="${n(y + (RADIO + 9) * Math.sin(giro))}">${escapar(String(texto(etiquetas[v])))}</text>`;
		const estima = heuristica[v];
		const dentro = estima === undefined ? '' : `<text class="heuristica" x="${n(x)}" y="${n(y + 8)}">${coma(estima)}</text>`;
		return `<g class="vertice${marcados.has(v) ? ' marcado' : ''}"><circle cx="${n(x)}" cy="${n(y)}" r="${RADIO}"/><text x="${n(x)}" y="${n(estima === undefined ? y : y - 5)}">${escapar(v)}</text>${dentro}${extra}</g>`;
	});

	const nombre = (/** @type {any} */ { de, a, peso }) => `${de}${dirigido ? ` ${t.a} ` : '–'}${a}${peso === undefined ? '' : ` (${t.peso} ${coma(peso)})`}`;
	const leido = [
		`${texto(descripcion) ?? `${dirigido ? t.dirigido : t.grafo}.`}`,
		`${t.vertices}: ${vertices.join(', ')}.`,
		`${dirigido ? t.arcos : t.aristas}: ${aristas.map(nombre).join(', ') || t.ninguna}.`,
		resaltar && `${t.resaltadas}: ${aristas.filter((_, i) => gruesas[i]).map((x) => nombre({ ...x, peso: undefined })).join(', ')}.`,
		marcados.size && `${t.marcados}: ${[...marcados].join(', ')}.`,
		Object.keys(etiquetas).length && `${t.etiquetas}: ${Object.entries(etiquetas).map(([v, e]) => `${v}: ${texto(e)}`).join(', ')}.`,
		Object.keys(heuristica).length && `${t.heuristica}: ${Object.entries(heuristica).map(([v, h]) => `${v}: ${coma(/** @type {number} */ (h))}`).join(', ')}.`,
	].filter(Boolean).join(' ');

	const punta = (/** @type {string} */ sufijo, /** @type {string} */ clase) =>
		`<marker id="${id}-${sufijo}" class="${clase}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z"/></marker>`;
	return `<figure class="grafo not-content" style="max-width:${n(Math.max(ancho, 220) * 1.05)}px">`
		+ `<svg viewBox="0 ${-arriba} ${n(ancho)} ${n(alto + arriba)}" style="max-width:${n(ancho * 1.05)}px" role="img" aria-label="${escapar(leido)}">`
		+ (dirigido ? `<defs>${punta('f', 'punta')}${punta('r', 'punta resaltada')}</defs>` : '')
		+ lineas.join('') + pesos.join('') + puntos.join('') + '</svg>'
		+ (pie ? `<figcaption>${renderMathText(texto(pie))}</figcaption>` : '')
		+ '</figure>';
}
