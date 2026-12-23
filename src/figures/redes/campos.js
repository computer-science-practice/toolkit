// @ts-check
// Fila de campos (`tipo: campos`, ver `schema.js`): cajas de ancho proporcional a su tamaño (bytes,
// bits), con su nombre dentro y, si se quiere, otro texto debajo. Cada fila puede empezar más a la
// derecha (`desde`) para alinear lo que va dentro de otra cosa, y llevar encima llaves que abarcan
// varios campos (`marcas`), como la parte de red de una dirección. Si un nombre no cabe en su caja,
// falla: hay que cambiar la escala o el texto.
import { canvas, MARGIN } from '../uml/canvas.js';
import { pick, textWidth } from '../uml/text.js';

const BOX = 34;
const MARK = 26;
const UNDER = 18;

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 */
export function drawFields(diagram, lang) {
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const c = canvas();
	const scale = diagram.escala ?? 10;
	const titles = diagram.filas.map((/** @type {any} */ f) => say(f.titulo));
	const left = MARGIN + (titles.some(Boolean) ? Math.max(...titles.map((/** @type {string} */ t) => textWidth(t, { size: 13 }))) + 14 : 0);
	let top = MARGIN;

	for (const [i, row] of diagram.filas.entries()) {
		const marks = row.marcas ?? [];
		if (marks.length) top += MARK;
		const x0 = left + (row.desde ?? 0) * scale;
		// Las llaves de encima: de `desde` a `hasta`, en las mismas unidades que los campos.
		for (const mark of marks) {
			const [a, b] = [x0 + mark.desde * scale, x0 + mark.hasta * scale];
			c.over.push(`<polyline class="red-llave" points="${a + 1},${top - 4} ${a + 1},${top - 10} ${b - 1},${top - 10} ${b - 1},${top - 4}"/>`);
			c.label(say(mark.texto), (a + b) / 2, top - 15, 'middle', 'red-texto', 13);
		}
		if (titles[i]) c.label(titles[i], left - 14, top + BOX / 2 + 5, 'end', 'red-texto', 13);
		let x = x0;
		const hasUnder = row.campos.some((/** @type {any} */ f) => f.debajo);
		for (const field of row.campos) {
			const w = field.ancho * scale;
			const name = say(field.texto);
			if (textWidth(name, { size: 13 }) + 6 > w) throw new Error(`Fila de campos: "${name}" no cabe en ${w} px; sube la escala o acorta el texto.`);
			c.over.push(`<rect class="red-campo red-tono-${field.tono ?? 0}" x="${x}" y="${top}" width="${w}" height="${BOX}"/>`);
			c.label(name, x + w / 2, top + BOX / 2 + 5, 'middle', 'red-texto', 13);
			if (field.debajo) c.label(say(field.debajo), x + w / 2, top + BOX + 14, 'middle', 'red-direccion', 12);
			x += w;
		}
		c.grow(x, top + BOX);
		top += BOX + (hasUnder ? UNDER : 0) + 12;
	}
	return c.svg(say(diagram.descripcion));
}
