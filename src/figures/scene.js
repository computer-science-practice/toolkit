// @ts-check
// Escena sencilla en el espacio, dibujada como SVG al compilar y vista siempre desde el mismo ángulo:
// planos, rectas, vectores, puntos y polígonos, con los tres ejes. Lo que queda detrás de un plano se
// ve a través de él, más apagado.
//
// - `descripcion`: lo que muestra la escena, para quien no la ve (obligatoria).
// - `lado`: el dibujo se recorta al cubo de -lado a lado en los tres ejes (3 por defecto).
// - `planos`: `{ ecuacion: [a, b, c, d], color?, etiqueta? }`, el plano ax + by + cz = d.
// - `rectas`: `{ punto: [x, y, z], direccion: [x, y, z], color?, etiqueta? }`.
// - `vectores`: `{ hasta, desde?, color?, etiqueta? }`. `puntos`: `{ en, color?, etiqueta? }`.
// - `poligonos`: `{ vertices: [[x, y, z], …], color?, etiqueta? }`, planos (las caras de un cubo).
// - `vista`: `{ giro, altura }` en grados; desde dónde se mira (35 y 20 por defecto).
// - `pie`: texto bajo la escena, con fórmulas entre dólares.
//
// Para que cada cosa tape a lo que tiene detrás, los planos se cortan entre sí (árbol BSP) y se pinta
// de lo más lejano a lo más cercano.
import { renderMathText } from '../math/index.js';

/** @typedef {[number, number, number]} Vec */
/** @typedef {{ kind: 'polygon'; points: Vec[]; edges: boolean[]; color: number }} Polygon */
/** @typedef {{ kind: 'segment'; points: [Vec, Vec]; color: number; className: string; head: boolean }} Segment */
/** @typedef {{ normal: Vec; offset: number; here: Piece[]; front: Tree; back: Tree }} Branch */
/** @typedef {Polygon | Segment} Piece */
/** @typedef {Branch | Segment[]} Tree */

const EPSILON = 1e-7;
const dot = (/** @type {Vec} */ a, /** @type {Vec} */ b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (/** @type {Vec} */ a, /** @type {Vec} */ b, /** @type {number} */ t) => /** @type {Vec} */ (a.map((v, i) => v + t * (b[i] - v)));
const minus = (/** @type {Vec} */ a, /** @type {Vec} */ b) => /** @type {Vec} */ (a.map((v, i) => v - b[i]));
const cross = (/** @type {Vec} */ a, /** @type {Vec} */ b) => /** @type {Vec} */ ([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
const unit = (/** @type {Vec} */ a) => /** @type {Vec} */ (a.map((v) => v / Math.hypot(...a)));
const escape = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/** El plano ax + by + cz = d dentro del cubo: un polígono con sus vértices en orden. */
function clipPlane(/** @type {number[]} */ [a, b, c, d], /** @type {number} */ side) {
	const normal = unit([a, b, c]);
	const offset = d / Math.hypot(a, b, c);
	/** @type {Vec[]} */
	const points = [];
	const add = (/** @type {Vec} */ p) => {
		if (!points.some((q) => Math.hypot(...minus(p, q)) < 1e-6)) points.push(p);
	};
	for (let axis = 0; axis < 3; axis++) {
		for (const u of [-side, side]) {
			for (const v of [-side, side]) {
				const start = /** @type {Vec} */ ([0, 0, 0]);
				start[axis] = -side;
				start[(axis + 1) % 3] = u;
				start[(axis + 2) % 3] = v;
				const end = /** @type {Vec} */ ([...start]);
				end[axis] = side;
				const [da, db] = [dot(normal, start) - offset, dot(normal, end) - offset];
				if (Math.abs(da) < EPSILON) add(start);
				if (Math.abs(db) < EPSILON) add(end);
				if (da * db < -EPSILON * EPSILON && Math.abs(da) >= EPSILON && Math.abs(db) >= EPSILON) add(along(start, end, da / (da - db)));
			}
		}
	}
	if (points.length < 3) return null;
	const center = /** @type {Vec} */ ([0, 1, 2].map((i) => points.reduce((sum, p) => sum + p[i], 0) / points.length));
	const first = unit(minus(points[0], center));
	const second = cross(normal, first);
	const angle = (/** @type {Vec} */ p) => Math.atan2(dot(minus(p, center), second), dot(minus(p, center), first));
	return points.sort((p, q) => angle(p) - angle(q));
}

/** El trozo de una recta dentro del cubo. @returns {[Vec, Vec] | null} */
function clipLine(/** @type {Vec} */ point, /** @type {Vec} */ direction, /** @type {number} */ side) {
	let [low, high] = [-Infinity, Infinity];
	for (let i = 0; i < 3; i++) {
		if (Math.abs(direction[i]) < EPSILON) {
			if (Math.abs(point[i]) > side + EPSILON) return null;
			continue;
		}
		const ends = [(-side - point[i]) / direction[i], (side - point[i]) / direction[i]].sort((a, b) => a - b);
		[low, high] = [Math.max(low, ends[0]), Math.min(high, ends[1])];
	}
	const at = (/** @type {number} */ t) => /** @type {Vec} */ (point.map((v, i) => v + t * direction[i]));
	return high - low > EPSILON ? [at(low), at(high)] : null;
}

/** La recta donde se cortan dos planos, o `null` si son paralelos. */
function intersection(/** @type {number[]} */ p, /** @type {number[]} */ q) {
	const [n, m] = [/** @type {Vec} */ (p.slice(0, 3)), /** @type {Vec} */ (q.slice(0, 3))];
	const direction = cross(n, m);
	const size = dot(direction, direction);
	if (size < EPSILON) return null;
	const combined = /** @type {Vec} */ (m.map((v, i) => p[3] * v - q[3] * n[i]));
	const point = /** @type {Vec} */ (cross(combined, direction).map((v) => v / size));
	return { point, direction };
}

/** Parte una pieza por un plano: lo de delante, lo de detrás o la pieza entera si está en él. */
function split(/** @type {Piece} */ piece, /** @type {Vec} */ normal, /** @type {number} */ offset) {
	const sides = piece.points.map((p) => dot(normal, p) - offset);
	/** @type {{ front?: Piece; back?: Piece; here?: Piece }} */
	if (sides.every((s) => Math.abs(s) < EPSILON)) return { here: piece };
	if (sides.every((s) => s > -EPSILON)) return { front: piece };
	if (sides.every((s) => s < EPSILON)) return { back: piece };
	if (piece.kind === 'segment') {
		const [a, b] = piece.points;
		const middle = along(a, b, sides[0] / (sides[0] - sides[1]));
		const [start, end] = [{ ...piece, points: /** @type {[Vec, Vec]} */ ([a, middle]), head: false }, { ...piece, points: /** @type {[Vec, Vec]} */ ([middle, b]) }];
		return sides[0] > 0 ? { front: start, back: end } : { front: end, back: start };
	}
	const half = (/** @type {number} */ sign) => {
		/** @type {Polygon} */
		const result = { ...piece, points: [], edges: [] };
		const { points, edges } = piece;
		points.forEach((point, i) => {
			const j = (i + 1) % points.length;
			const [s, next] = [sides[i] * sign, sides[j] * sign];
			const inside = s > -EPSILON;
			const crosses = (s > EPSILON && next < -EPSILON) || (s < -EPSILON && next > EPSILON);
			const onlyTouches = Math.abs(s) <= EPSILON && next < -EPSILON;
			if (inside) {
				result.points.push(point);
				// El borde que sale del plano hacia fuera es un corte, no un borde de verdad.
				result.edges.push(onlyTouches ? false : edges[i]);
			}
			if (crosses) {
				result.points.push(along(point, points[j], sides[i] / (sides[i] - sides[j])));
				result.edges.push(s > 0 ? false : edges[i]);
			}
		});
		return result;
	};
	return { front: half(1), back: half(-1) };
}

/** Árbol que ordena las piezas respecto a los planos de las demás. @returns {Tree} */
function build(/** @type {Piece[]} */ pieces) {
	const index = pieces.findIndex((piece) => piece.kind === 'polygon');
	if (index < 0) return /** @type {Segment[]} */ (pieces);
	const root = /** @type {Polygon} */ (pieces[index]);
	const normal = unit(cross(minus(root.points[1], root.points[0]), minus(root.points[2], root.points[0])));
	const offset = dot(normal, root.points[0]);
	/** @type {Piece[]} */
	const [front, back, here] = [[], [], []];
	for (const piece of pieces) {
		if (piece === root) {
			here.unshift(piece);
			continue;
		}
		const parts = split(piece, normal, offset);
		if (parts.front) front.push(parts.front);
		if (parts.back) back.push(parts.back);
		if (parts.here) here.push(parts.here);
	}
	return { normal, offset, here, front: build(front), back: build(back) };
}

/** Las piezas, de la más lejana a la más cercana a quien mira. @returns {Piece[]} */
function sorted(/** @type {Tree} */ tree, /** @type {Vec} */ toViewer) {
	if (Array.isArray(tree)) return [...tree].sort((a, b) => depth(a, toViewer) - depth(b, toViewer));
	const facing = dot(tree.normal, toViewer) > 0;
	const [far, near] = facing ? [tree.back, tree.front] : [tree.front, tree.back];
	return [...sorted(far, toViewer), ...tree.here, ...sorted(near, toViewer)];
}
const depth = (/** @type {Piece} */ piece, /** @type {Vec} */ toViewer) => piece.points.reduce((sum, p) => sum + dot(p, toViewer), 0) / piece.points.length;

/**
 * HTML de la escena (`<figure>` con el SVG y, si hay, el pie).
 * @param {any} props
 */
export function dibujarEscena(props) {
	const { descripcion, lado = 3, planos = [], rectas = [], vectores = [], puntos = [], poligonos = [], vista = {}, pie, compacta = false } = props;
	if (!descripcion) throw new Error('La escena necesita una descripción.');
	const where = `la escena "${descripcion}"`;
	const [giro, altura] = [((vista.giro ?? 35) * Math.PI) / 180, ((vista.altura ?? 20) * Math.PI) / 180];
	/** @type {Vec} */
	const toViewer = [Math.cos(altura) * Math.cos(giro), Math.cos(altura) * Math.sin(giro), Math.sin(altura)];
	/** @type {Vec} */
	const right = [-Math.sin(giro), Math.cos(giro), 0];
	const up = cross(toViewer, right);
	const scale = 420 / (2 * lado * Math.SQRT2 * 1.06);
	const project = (/** @type {Vec} */ p) => [dot(p, right) * scale, -dot(p, up) * scale];

	/** @type {Piece[]} */
	const pieces = [];
	/** @type {{ at: Vec; text: string; color?: number }[]} */
	const labels = [];
	const addSegment = (/** @type {[Vec, Vec]} */ points, /** @type {string} */ className, color = 0, head = false) => pieces.push({ kind: 'segment', points, color, className, head });

	planos.forEach((/** @type {any} */ plano, /** @type {number} */ i) => {
		const points = clipPlane(plano.ecuacion, lado);
		if (!points) throw new Error(`En ${where}, el plano ${i + 1} no pasa por el cubo que se dibuja.`);
		const color = plano.color ?? i;
		pieces.push({ kind: 'polygon', points, edges: points.map(() => true), color });
		// La etiqueta, junto al vértice más alto en el dibujo.
		if (plano.etiqueta) labels.push({ at: [...points].sort((p, q) => dot(q, up) - dot(p, up))[0], text: plano.etiqueta, color });
		for (const otro of planos.slice(0, i)) {
			const line = intersection(plano.ecuacion, otro.ecuacion);
			const points = line && clipLine(line.point, line.direction, lado);
			if (points) addSegment(points, 'corte');
		}
	});
	poligonos.forEach((/** @type {any} */ p) => {
		pieces.push({ kind: 'polygon', points: p.vertices, edges: p.vertices.map(() => true), color: p.color ?? 0 });
		if (p.etiqueta) labels.push({ at: p.vertices[0], text: p.etiqueta, color: p.color });
	});
	const end = lado * 1.15;
	[['x', [end, 0, 0]], ['y', [0, end, 0]], ['z', [0, 0, end]]].forEach(([name, tip]) => {
		const point = /** @type {Vec} */ (tip);
		addSegment([/** @type {Vec} */ (point.map((v) => -v * 0.55)), point], 'eje', 0, true);
		labels.push({ at: /** @type {Vec} */ (point.map((v) => v * 1.06)), text: /** @type {string} */ (name) });
	});
	rectas.forEach((/** @type {any} */ recta, /** @type {number} */ i) => {
		const points = clipLine(recta.punto, recta.direccion, lado);
		if (!points) throw new Error(`En ${where}, la recta ${i + 1} no pasa por el cubo que se dibuja.`);
		addSegment(points, 'recta', recta.color ?? i);
		if (recta.etiqueta) labels.push({ at: [...points].sort((p, q) => dot(q, up) - dot(p, up))[0], text: recta.etiqueta, color: recta.color ?? i });
	});
	vectores.forEach((/** @type {any} */ v, /** @type {number} */ i) => {
		addSegment([v.desde ?? [0, 0, 0], v.hasta], 'vector', v.color ?? i, true);
		if (v.etiqueta) labels.push({ at: v.hasta, text: v.etiqueta, color: v.color ?? i });
	});
	puntos.forEach((/** @type {any} */ p) => {
		addSegment([p.en, p.en], 'punto', p.color ?? 0);
		if (p.etiqueta) labels.push({ at: p.en, text: p.etiqueta });
	});

	const path = (/** @type {Vec[]} */ points) => points.map((p) => project(p).map(r).join(',')).join(' L');
	const draw = (/** @type {Piece} */ piece) => {
		const color = `c${piece.color}`;
		if (piece.kind === 'polygon') {
			const border = piece.points.map((p, i) => (piece.edges[i] ? `M${path([p, piece.points[(i + 1) % piece.points.length]])}` : '')).join('');
			return `<g class="cara ${color}"><path d="M${path(piece.points)} Z" class="relleno" />${border ? `<path d="${border}" class="borde" />` : ''}</g>`;
		}
		const [a, b] = piece.points.map(project);
		if (piece.className === 'punto') return `<circle cx="${r(a[0])}" cy="${r(a[1])}" r="4.5" class="punto ${color}" />`;
		let head = '';
		let last = b;
		if (piece.head) {
			const direction = Math.atan2(b[1] - a[1], b[0] - a[0]);
			const size = piece.className === 'eje' ? 8 : 11;
			const wing = (/** @type {number} */ turn) => `${r(b[0] - size * Math.cos(direction + turn))},${r(b[1] - size * Math.sin(direction + turn))}`;
			head = `<path d="M${r(b[0])},${r(b[1])} L${wing(0.38)} L${wing(-0.38)} Z" class="punta" />`;
			const back = Math.min(size * 0.65, Math.hypot(b[0] - a[0], b[1] - a[1]));
			last = [b[0] - back * Math.cos(direction), b[1] - back * Math.sin(direction)];
		}
		return `<g class="${piece.className} ${color}"><path d="M${r(a[0])},${r(a[1])} L${r(last[0])},${r(last[1])}" class="trazo" />${head}</g>`;
	};

	// El marco, ajustado a lo que se ve.
	const visible = [...pieces.flatMap((piece) => piece.points), ...labels.map(({ at }) => at)].map(project);
	const [xs, ys] = [visible.map((p) => p[0]), visible.map((p) => p[1])];
	const margin = 22;
	const [left, top] = [Math.min(...xs) - margin, Math.min(...ys) - margin];
	const [width, height] = [Math.max(...xs) + margin - left, Math.max(...ys) + margin - top];

	const svg = [
		`<svg viewBox="${r(left)} ${r(top)} ${r(width)} ${r(height)}" role="img" aria-label="${escape(descripcion)}" xmlns="http://www.w3.org/2000/svg">`,
		...sorted(build(pieces), toViewer).map(draw),
		...labels.map(({ at, text, color }) => {
			const [x, y] = project(at);
			const axis = color === undefined && ['x', 'y', 'z'].includes(text);
			return `<text x="${r(x + (axis ? 0 : 7))}" y="${r(y + (axis ? 4 : -7))}"${axis ? ' text-anchor="middle"' : ''} class="${axis ? 'nombre-eje' : 'etiqueta'}">${escape(text)}</text>`;
		}),
		'</svg>',
	].join('');
	return `<figure class="grafica escena${compacta ? ' compacta' : ''}">${svg}${pie ? `<figcaption><p>${renderMathText(pie, { where })}</p></figcaption>` : ''}</figure>`;
}
