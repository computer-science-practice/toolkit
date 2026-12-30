// @ts-check
// Tableros: una cuadrícula con obstáculos y un camino, las reinas, el juego de las fichas que se deslizan, el tres en raya…
import { canvas, show } from './canvas.js';

const TEXTS = {
	es: { board: 'Tablero de {c} columnas y {r} filas.', walls: 'Obstáculos', path: 'Camino', notes: 'Números', marks: 'Casillas resaltadas', row: 'Fila', free: 'libre', wall: 'obstáculo' },
	en: { board: 'Board with {c} columns and {r} rows.', walls: 'Obstacles', path: 'Path', notes: 'Numbers', marks: 'Highlighted squares', row: 'Row', free: 'free', wall: 'obstacle' },
};

/** @param {any} d @param {'es' | 'en'} lang */
export function drawBoard(d, lang) {
	const c = canvas(lang);
	const t = TEXTS[lang];
	const side = d.lado ?? 38;
	const rows = d.filas.map((/** @type {string} */ row) => [...row]);
	const columns = rows[0].length;
	if (rows.some((/** @type {string[]} */ row) => row.length !== columns)) throw new Error('Todas las filas del tablero tienen que medir lo mismo.');
	const center = (/** @type {number[]} */ [x, y]) => [(x + 0.5) * side, (y + 0.5) * side];
	const inside = (/** @type {number[]} */ [x, y]) => {
		if (!(x >= 0 && x < columns && y >= 0 && y < rows.length)) throw new Error(`La casilla [${x}, ${y}] está fuera del tablero.`);
		return [x, y];
	};
	const marked = new Set((d.marcas ?? []).map((/** @type {number[]} */ p) => inside(p).join()));
	const pieces = new Set(d.piezas ?? '');
	rows.forEach((/** @type {string[]} */ row, /** @type {number} */ y) =>
		row.forEach((cell, x) => {
			const cls = cell === '#' ? 'ia-muro' : marked.has(`${x},${y}`) ? 'ia-casilla ia-casilla-marca' : d.damero && (x + y) % 2 ? 'ia-casilla ia-casilla-oscura' : 'ia-casilla';
			c.rect(x * side, y * side, side, side, cls, 'under');
			if (cell === '#' || cell === '.') return;
			const [cx, cy] = center([x, y]);
			if (pieces.has(cell)) c.rect(x * side + 4, y * side + 4, side - 8, side - 8, 'ia-ficha', 'main', 4);
			c.label(cell, cx, cy, { cls: 'ia-nombre', size: 16 });
		}),
	);
	for (const [key, value] of Object.entries(d.notas ?? {})) {
		const [x, y] = inside(key.split(',').map(Number));
		const [cx, cy] = center([x, y]);
		const alone = rows[y][x] === '.';
		// Junto a una letra, la nota acaba siempre a la misma distancia del borde: las largas crecen hacia dentro.
		c.label(value, alone ? cx : (x + 1) * side - 5, cy + (alone ? 0 : side * 0.3), { cls: 'ia-nota', size: alone ? 13 : 12, anchor: alone ? 'middle' : 'end' });
	}
	if (d.camino?.length) {
		const points = d.camino.map((/** @type {number[]} */ p) => center(inside(p)));
		c.line(points, 'ia-camino', { layer: 'main' });
		const [a, b] = points.slice(-2);
		if (b) c.head(b[0], b[1], Math.atan2(b[1] - a[1], b[0] - a[0]), 'fis-punta fis-c', 11);
	}
	if (d.ejes) {
		for (let x = 0; x < columns; x++) c.label(x + 1, (x + 0.5) * side, -12, { cls: 'fis-nota', size: 13 });
		for (let y = 0; y < rows.length; y++) c.label(y + 1, -8, (y + 0.5) * side, { cls: 'fis-nota', size: 13, anchor: 'end' });
	}
	const spot = (/** @type {number[]} */ [x, y]) => `(${x + 1}, ${y + 1})`;
	const text = [
		d.descripcion ? c.say(d.descripcion) : t.board.replace('{c}', String(columns)).replace('{r}', String(rows.length)),
		...rows.map((/** @type {string[]} */ row, /** @type {number} */ y) => `${t.row} ${y + 1}: ${row.map((cell) => (cell === '#' ? t.wall : cell === '.' ? t.free : cell)).join(', ')}.`),
		d.camino?.length && `${t.path}: ${d.camino.map(spot).join(', ')}.`,
		d.notas && `${t.notes}: ${Object.entries(d.notas).map(([k, v]) => `${spot(k.split(',').map(Number))} ${show(/** @type {any} */ (v))}`).join('; ')}.`,
		d.marcas?.length && `${t.marks}: ${d.marcas.map(spot).join(', ')}.`,
	].filter(Boolean).join(' ');
	return c.svg(text);
}
