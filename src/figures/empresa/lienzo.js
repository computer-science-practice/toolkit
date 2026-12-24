// @ts-check
// Lienzo del modelo de negocio (`tipo: lienzo`, ver `schema.js`): los nueve bloques del Business Model
// Canvas en su cuadrícula de siempre, o los del Lean Canvas con `variante: lean`. Cada bloque lleva su
// nombre y, debajo, notas cortas. Los `resaltados` se rellenan con el color de acento, y el bloque de la
// `pregunta` lleva solo un "?" grande, para preguntar qué va en él. El alto de las filas crece con las
// notas; el ancho, `ancho` (620 si no se dice; en los ejercicios, como mucho 560).
import { canvas, MARGIN, wrap } from '../uml/canvas.js';
import { pick } from '../uml/text.js';

// Cada bloque: [columna, fila, columnas, filas] en una cuadrícula de 10 columnas y 3 filas: las dos de
// arriba para los siete bloques del cliente y de la empresa, la de abajo para costes e ingresos.
export const LIENZOS = {
	negocio: {
		socios: { nombre: 'Socios clave|Key partners', en: [0, 0, 2, 2] },
		actividades: { nombre: 'Actividades clave|Key activities', en: [2, 0, 2, 1] },
		recursos: { nombre: 'Recursos clave|Key resources', en: [2, 1, 2, 1] },
		propuesta: { nombre: 'Propuesta de valor|Value proposition', en: [4, 0, 2, 2] },
		relaciones: { nombre: 'Relaciones con clientes|Customer relationships', en: [6, 0, 2, 1] },
		canales: { nombre: 'Canales|Channels', en: [6, 1, 2, 1] },
		segmentos: { nombre: 'Segmentos de clientes|Customer segments', en: [8, 0, 2, 2] },
		costes: { nombre: 'Estructura de costes|Cost structure', en: [0, 2, 5, 1] },
		ingresos: { nombre: 'Fuentes de ingresos|Revenue streams', en: [5, 2, 5, 1] },
	},
	lean: {
		problema: { nombre: 'Problema|Problem', en: [0, 0, 2, 2] },
		solucion: { nombre: 'Solución|Solution', en: [2, 0, 2, 1] },
		metricas: { nombre: 'Métricas clave|Key metrics', en: [2, 1, 2, 1] },
		propuesta: { nombre: 'Propuesta única de valor|Unique value proposition', en: [4, 0, 2, 2] },
		ventaja: { nombre: 'Ventaja injusta|Unfair advantage', en: [6, 0, 2, 1] },
		canales: { nombre: 'Canales|Channels', en: [6, 1, 2, 1] },
		segmentos: { nombre: 'Segmentos de clientes|Customer segments', en: [8, 0, 2, 2] },
		costes: { nombre: 'Estructura de costes|Cost structure', en: [0, 2, 5, 1] },
		ingresos: { nombre: 'Fuentes de ingresos|Revenue streams', en: [5, 2, 5, 1] },
	},
};

const PAD = 7;
const TITLE = 12;
const NOTE = 12;
const LINE = 15;
const QUESTION = 44;

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 */
export function drawCanvas(diagram, lang) {
	const say = (/** @type {string} */ text) => pick(text, lang);
	const blocks = LIENZOS[diagram.variante === 'lean' ? 'lean' : 'negocio'];
	const notes = diagram.bloques ?? {};
	const highlighted = new Set(diagram.resaltados ?? []);
	for (const key of [...Object.keys(notes), ...highlighted, ...(diagram.pregunta ? [diagram.pregunta] : [])]) {
		if (!(key in blocks)) throw new Error(`Lienzo: el bloque "${key}" no existe en ${diagram.variante === 'lean' ? 'el Lean Canvas' : 'el lienzo del modelo de negocio'} (son ${Object.keys(blocks).join(', ')}).`);
	}
	const width = diagram.ancho ?? 620;
	const unit = (width - 2 * MARGIN) / 10;

	// Lo que ocupa cada bloque por dentro: el nombre y las notas, partidos al ancho del bloque.
	const content = Object.fromEntries(Object.entries(blocks).map(([key, block]) => {
		const inner = block.en[2] * unit - 2 * PAD;
		const title = wrap(say(block.nombre), inner, TITLE);
		const lines = key === diagram.pregunta ? [] : (notes[key] ?? []).map((/** @type {string} */ n) => wrap(say(n), inner - 10, NOTE));
		const needed = PAD + title.length * LINE + 4 + (key === diagram.pregunta ? QUESTION + 8 : lines.flat().length * LINE + lines.length * 3) + PAD;
		return [key, { title, lines, needed }];
	}));
	// Alto de cada fila: lo justo para que quepa todo, y nunca menos de 70.
	const rows = [70, 70, 70];
	for (const [key, block] of Object.entries(blocks)) {
		const [, row, , span] = block.en;
		const each = content[key].needed / span;
		for (let r = row; r < row + span; r++) rows[r] = Math.max(rows[r], each);
	}
	const top = (/** @type {number} */ r) => MARGIN + rows.slice(0, r).reduce((a, b) => a + b, 0);

	const c = canvas();
	for (const [key, block] of Object.entries(blocks)) {
		const [col, row, cols, span] = block.en;
		const [x, y] = [MARGIN + col * unit, top(row)];
		const [w, h] = [cols * unit, top(row + span) - top(row)];
		const cls = highlighted.has(key) ? 'lienzo-bloque lienzo-resaltado' : 'lienzo-bloque';
		c.over.push(`<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"/>`);
		c.grow(x + w, y + h);
		const { title, lines } = content[key];
		let ty = y + PAD + 11;
		for (const t of title) {
			c.label(t, x + PAD, ty, 'start', 'lienzo-nombre', TITLE);
			ty += LINE;
		}
		ty += 4;
		if (key === diagram.pregunta) {
			c.label('?', x + w / 2, Math.max(ty + QUESTION - 8, y + h / 2 + 14), 'middle', 'lienzo-pregunta', QUESTION);
			continue;
		}
		for (const note of lines) {
			c.over.push(`<circle class="lienzo-punto" cx="${x + PAD + 3}" cy="${ty - 4}" r="2"/>`);
			for (const t of note) {
				c.label(t, x + PAD + 10, ty, 'start', 'lienzo-nota', NOTE);
				ty += LINE;
			}
			ty += 3;
		}
	}
	return c.svg(say(diagram.descripcion));
}
