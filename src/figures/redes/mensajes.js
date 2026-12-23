// @ts-check
// Mensajes en el tiempo (`tipo: mensajes`, ver `schema.js`): una línea vertical por equipo, con el
// tiempo hacia abajo, y una flecha inclinada por mensaje, de cuando sale a cuando llega. Al lado de
// una línea se marcan intervalos (un RTT, una transmisión) con una llave y su texto. Los tiempos son
// números en cualquier unidad: el generador los calcula con los mismos datos con los que dibuja.
import { canvas, MARGIN } from '../uml/canvas.js';
import { pick, textWidth } from '../uml/text.js';

const HEAD = 44; // alto de la fila de nombres
const SIDE = 120; // sitio a los lados para los intervalos

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 */
export function drawMessages(diagram, lang) {
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const c = canvas();
	const gap = diagram.separacion ?? 220;
	const scale = diagram.escala ?? 40;
	const ids = Object.keys(diagram.equipos);
	/** @type {Map<string, number>} */
	const xs = new Map(ids.map((id, i) => [id, MARGIN + SIDE + i * gap]));
	const x = (/** @type {string} */ id) => {
		const found = xs.get(id);
		if (found === undefined) throw new Error(`Mensajes en el tiempo: no existe el equipo "${id}".`);
		return found;
	};
	const y = (/** @type {number} */ t) => MARGIN + HEAD + 14 + t * scale;
	const times = [0, ...(diagram.mensajes ?? []).flatMap((/** @type {any} */ m) => [m.sale, m.llega]), ...(diagram.intervalos ?? []).flatMap((/** @type {any} */ i) => [i.desde, i.hasta]), ...(diagram.marcas ?? []).map((/** @type {any} */ m) => m.en)];
	const end = y(Math.max(...times)) + 22;

	// Equipos: el nombre arriba, en una caja, y su línea de tiempo.
	for (const id of ids) {
		const name = say(diagram.equipos[id]);
		const w = textWidth(name, { size: 14, bold: true }) + 20;
		c.over.push(`<rect class="red-acento" x="${x(id) - w / 2}" y="${MARGIN}" width="${w}" height="30" rx="4"/>`);
		c.label(name, x(id), MARGIN + 20, 'middle', 'red-nombre', 14);
		c.line([
			[x(id), MARGIN + 30],
			[x(id), end],
		]);
	}

	// Mensajes: flecha de (equipo de origen, sale) a (equipo de destino, llega), con su texto encima.
	for (const m of diagram.mensajes ?? []) {
		if (m.llega < m.sale) throw new Error(`Mensajes en el tiempo: "${pick(m.texto ?? '', 'es')}" llega antes de salir.`);
		const p = [x(m.de), y(m.sale)];
		let q = [x(m.a), y(m.llega)];
		if (m.perdido) q = [p[0] + (q[0] - p[0]) * 0.55, p[1] + (q[1] - p[1]) * 0.55];
		c.over.push(`<polyline class="red-mensaje" points="${p.join(',')} ${q.join(',')}"/>`);
		if (m.perdido) c.over.push(`<path class="red-mensaje" d="M${q[0] - 7} ${q[1] - 7}l14 14M${q[0] + 7} ${q[1] - 7}l-14 14"/>`);
		else {
			const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
			const [ux, uy] = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
			const base = [q[0] - ux * 11, q[1] - uy * 11];
			c.over.push(`<polyline class="red-mensaje" points="${base[0] - uy * 5},${base[1] + ux * 5} ${q.join(',')} ${base[0] + uy * 5},${base[1] - ux * 5}"/>`);
		}
		const t = say(m.texto);
		if (t) {
			const at = m.perdido ? 0.45 : 0.5;
			const mx = p[0] + (q[0] - p[0]) * at;
			const my = p[1] + (y(m.perdido ? m.sale + (m.llega - m.sale) * 0.55 : m.llega) - p[1]) * at;
			// Encima de la flecha: tanto más arriba cuanto más inclinada, para que no la pise.
			const w = textWidth(t, { size: 13 });
			const slope = Math.abs((q[1] - p[1]) / (q[0] - p[0] || 1));
			c.label(t, mx, my - 6 - slope * (w / 2 + 4), 'middle', 'red-texto', 13);
		}
	}

	// Intervalos: una llave al lado de la línea de un equipo, con su texto.
	for (const span of diagram.intervalos ?? []) {
		const right = span.lado === 'derecha';
		const bx = x(span.equipo) + (right ? 14 : -14);
		const [y0, y1] = [y(span.desde), y(span.hasta)];
		const out = right ? 6 : -6;
		c.over.push(`<polyline class="red-llave" points="${bx},${y0} ${bx + out},${y0} ${bx + out},${y1} ${bx},${y1}"/>`);
		say(span.texto)
			.split('\n')
			.forEach((line, i, all) => c.label(line, bx + out * 2, (y0 + y1) / 2 + 4 + (i - (all.length - 1) / 2) * 15, right ? 'start' : 'end', 'red-texto', 13));
	}

	// Marcas: un punto en la línea de un equipo en un momento, con un texto al lado.
	for (const mark of diagram.marcas ?? []) {
		const right = mark.lado !== 'izquierda';
		c.over.push(`<circle class="red-punto" cx="${x(mark.equipo)}" cy="${y(mark.en)}" r="3.5"/>`);
		c.label(say(mark.texto), x(mark.equipo) + (right ? 10 : -10), y(mark.en) + 4, right ? 'start' : 'end', 'red-direccion', 12);
	}

	c.grow(x(ids[ids.length - 1]) + SIDE, end);
	return c.svg(say(diagram.descripcion));
}
