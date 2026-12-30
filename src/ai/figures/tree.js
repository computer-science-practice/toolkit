// @ts-check
// Árboles: de búsqueda, de juego y de decisión. `layout` coloca los nodos; lo usa también el ejercicio `arbol-juego`, que pone
// las casillas encima del dibujo.
import { walk } from '../game.js';
import { canvas, show, textWidth } from './canvas.js';

const SIZE = 17;
/** En un árbol con cajas, a qué altura de la rama va su texto: cerca del hijo, donde las ramas ya están separadas. */
const NEAR = 0.6;

/** Medio ancho y medio alto de un nodo. @param {any} node @param {'es' | 'en'} lang @param {any} options */
function size(node, lang, { boxes, room }) {
	const inside = nameOf(node, lang, true);
	if (node.t) return [24, 20];
	if (boxes) return [Math.max(20, textWidth(inside) / 2 + 10), 15];
	if (node.v !== undefined && node.n === undefined) return [Math.max(room ? 20 : 15, textWidth(inside) / 2 + 6), 14];
	return [Math.max(SIZE, textWidth(inside) / 2 + 7), SIZE];
}

const say = (/** @type {string | number | undefined} */ v, /** @type {string} */ lang) => (v === undefined ? '' : typeof v === 'number' ? show(v) : show(v.split('|')[lang === 'en' ? 1 : 0] ?? v.split('|')[0]));
/** Lo que va dentro del nodo: en los de juego y en las hojas, el valor; en los demás, el nombre. */
const nameOf = (/** @type {any} */ node, /** @type {'es' | 'en'} */ lang, inside = false) => (inside && (node.t || node.n === undefined) ? say(node.v, lang) : say(node.n ?? node.v, lang));

/**
 * El sitio de cada nodo, por su camino: `{ x, y, w, h }`, con el centro y la mitad del ancho y del alto.
 * @param {any} root @param {'es' | 'en'} lang
 * @param {{ boxes?: boolean; gap?: number; row?: number; room?: boolean }} [options] `room`: con sitio para escribir en las hojas.
 */
export function layout(root, lang, { boxes = false, gap = 14, row = 74, room = false } = {}) {
	/** @type {Record<string, { x: number; y: number; w: number; h: number }>} */
	const places = {};
	/** Hasta dónde llega lo ya puesto en cada profundidad. @type {number[]} */
	const edge = [];
	const shift = (/** @type {string} */ path, /** @type {number} */ dx) => {
		for (const key of Object.keys(places)) if (path === '' || key === path || key.startsWith(`${path}.`)) places[key].x += dx;
	};
	const put = (/** @type {any} */ node, /** @type {string} */ path, /** @type {number} */ depth) => {
		const [w, h] = size(node, lang, { boxes, room });
		const note = node.x ? textWidth(say(node.x, lang), { size: 12 }) + 6 : 0;
		// En un árbol de juego, el nombre va a la izquierda del triángulo.
		const before = node.t && node.n ? textWidth(say(node.n, lang)) + 2 : 0;
		// Con cajas, los textos de dos ramas hermanas no se pisan: cada hijo guarda sitio para el suyo.
		const wide = boxes && node.e !== undefined ? Math.max(w, (textWidth(say(node.e, lang), { size: 13 }) / 2 + 5) / NEAR - gap / 2) : w;
		const kids = node.h ?? [];
		/** @type {number[]} */
		const xs = kids.map((/** @type {any} */ kid, /** @type {number} */ i) => {
			const child = path === '' ? String(i) : `${path}.${i}`;
			put(kid, child, depth + 1);
			return places[child].x;
		});
		let x = xs.length ? (places[path === '' ? '0' : `${path}.0`].x + places[path === '' ? String(kids.length - 1) : `${path}.${kids.length - 1}`].x) / 2 : 0;
		const least = (edge[depth] ?? -gap) + gap + wide + before;
		if (!xs.length) x = least;
		places[path] = { x, y: depth * row, w, h };
		if (x < least) {
			const dx = least - x;
			if (path === '') for (const key of Object.keys(places)) places[key].x += dx;
			else shift(path, dx);
			for (let d = depth + 1; d < edge.length; d++) if (Object.keys(places).some((k) => k.startsWith(`${path}.`) && k.split('.').length === d)) edge[d] += dx;
			x = least;
		}
		edge[depth] = places[path].x + wide + note;
	};
	put(root, '', 0);
	return places;
}

const parentOf = (/** @type {string} */ path) => (path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : '');

const TEXTS = {
	es: { tree: 'Árbol', root: 'raíz', max: 'MAX', min: 'MIN', azar: 'azar', leaf: 'hoja', children: 'hijos', cut: 'rama podada', marked: 'resaltado', of: 'de', branch: 'rama' },
	en: { tree: 'Tree', root: 'root', max: 'MAX', min: 'MIN', azar: 'chance', leaf: 'leaf', children: 'children', cut: 'pruned branch', marked: 'highlighted', of: 'of', branch: 'branch' },
};

/** Lo que muestra el árbol, para quien no lo ve: cada nodo con sus hijos. @param {any} d @param {'es' | 'en'} lang */
function describe(d, lang) {
	const t = TEXTS[lang];
	const nodes = walk(d.raiz);
	const name = (/** @type {any} */ node, /** @type {string} */ path) => say(node.n, lang) || (node.v !== undefined ? say(node.v, lang) : path === '' ? t.root : `${t.children} ${path}`);
	const parts = nodes.filter(({ node, path }) => node.h?.length || path === '').map(({ node, path }) => {
		const kind = node.t ? ` (${t[/** @type {'max'} */ (node.t)]}${node.v === undefined ? '' : `, ${say(node.v, lang)}`})` : '';
		const kids = (node.h ?? []).map((/** @type {any} */ kid, /** @type {number} */ i) => {
			const extra = [kid.e !== undefined && `${t.branch} ${say(kid.e, lang)}`, node.p && show(node.p[i]), kid.n !== undefined && !kid.t && kid.v !== undefined && say(kid.v, lang), kid.x && say(kid.x, lang), kid.quita && t.cut, kid.marca && t.marked].filter(Boolean);
			return `${name(kid, path === '' ? String(i) : `${path}.${i}`)}${extra.length ? ` (${extra.join(', ')})` : ''}`;
		});
		return `${name(node, path)}${kind}${node.x ? ` [${say(node.x, lang)}]` : ''}${kids.length ? `: ${kids.join('; ')}` : ''}`;
	});
	return `${d.descripcion ? `${say(d.descripcion, lang)} ` : `${t.tree}. `}${parts.join('. ')}.`;
}

/** @param {any} d @param {'es' | 'en'} lang @param {{ blank?: boolean; room?: boolean }} [options] `blank`: sin los valores de los nodos de dentro. */
export function drawTree(d, lang, { blank = false, room = false } = {}) {
	const c = canvas(lang);
	const boxes = d.forma === 'caja';
	const row = d.alto ?? (boxes && walk(d.raiz).some(({ node }) => node.e !== undefined) ? 86 : 74);
	const places = layout(d.raiz, lang, { boxes, gap: d.separacion, row, room });
	const nodes = walk(d.raiz);
	const gone = (/** @type {string} */ path) => nodes.some(({ node, path: p }) => node.quita && (path === p || path.startsWith(`${p}.`)));
	const left = Math.min(...Object.values(places).map((p) => p.x - p.w));
	for (const { node, path } of nodes) {
		const at = places[path];
		const dim = node.gris || gone(path) ? ' ia-gris' : '';
		if (path !== '') {
			const from = places[parentOf(path)];
			const parent = /** @type {any} */ (nodes.find(({ path: p }) => p === parentOf(path))?.node);
			const start = [from.x, from.y + (parent.t === 'min' ? from.h - 2 : from.h - (parent.t === 'max' ? 4 : 0))];
			const end = [at.x, at.y - at.h];
			const strong = node.marca && (parent.marca || (!boxes && path.split('.').length === 1)) ? ' ia-fuerte' : '';
			c.line([start, end], `ia-rama${dim}${strong}${node.quita ? ' ia-podada' : ''}`, { layer: 'under' });
			const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
			if (node.quita) {
				const angle = Math.atan2(end[1] - start[1], end[0] - start[0]) + Math.PI / 2;
				const [dx, dy] = [8 * Math.cos(angle), 8 * Math.sin(angle)];
				c.line([[middle[0] - dx, middle[1] - dy], [middle[0] + dx, middle[1] + dy]], 'ia-corte');
			}
			const branch = node.e ?? (parent.p ? show(parent.p[Number(path.split('.').at(-1))]) : undefined);
			if (branch !== undefined && boxes) c.label(branch, start[0] + (end[0] - start[0]) * NEAR, start[1] + (end[1] - start[1]) * NEAR, { size: 13, cls: `ia-peso${dim}` });
			else if (branch !== undefined) c.label(branch, middle[0] + (end[0] < start[0] - 4 ? -3 : end[0] > start[0] + 4 ? 3 : 0), middle[1], { size: 13, cls: `ia-peso${dim}` });
		}
		const cls = `fis-forma${node.marca ? ' ia-marcado' : ''}${dim}`;
		const { x, y, w, h } = at;
		if (node.t === 'max') c.line([[x, y - h], [x + w, y + h], [x - w, y + h]], cls, { close: true });
		else if (node.t === 'min') c.line([[x - w, y - h], [x + w, y - h], [x, y + h]], cls, { close: true });
		else if (node.t === 'azar') c.circle(x, y, 19, cls);
		else if (boxes || node.n === undefined) c.rect(x - w, y - h, 2 * w, 2 * h, cls, 'main', boxes ? 6 : 2);
		else if (w > SIZE) c.rect(x - w, y - h, 2 * w, 2 * h, cls, 'main', SIZE);
		else c.circle(x, y, SIZE, cls);
		const inside = nameOf(node, lang, true);
		if (inside && !(blank && node.t)) c.label(inside, x, y + (node.t === 'max' ? 6 : node.t === 'min' ? -6 : 0), { cls: `ia-nombre${node.marca ? ' ia-dentro' : ''}${dim}`, size: node.t && inside.length > 2 ? 13 : 14 });
		if (node.t && node.n) c.label(node.n, x - w - 2, y - (node.t === 'max' ? 6 : 6), { anchor: 'end', cls: `ia-nombre${dim}` });
		// El valor de un nodo con nombre que no es de juego, y la nota, a su derecha.
		const note = [!node.t && node.n !== undefined && node.v !== undefined && !boxes ? say(node.v, lang) : '', say(node.x, lang)].filter(Boolean).join(' ');
		if (note) c.label(note, x + w + 4, y - (node.t ? 8 : 0), { anchor: 'start', size: 12, cls: `ia-nota${dim}` });
	}
	d.niveles?.forEach((/** @type {string} */ level, /** @type {number} */ i) => c.label(level, left - 26, i * row, { anchor: 'end', cls: 'fis-nota', size: 13 }));
	return c.svg(describe(d, lang));
}
