// @ts-check
// Figuras de luz y ondas (ver `schema.js`): rayos que cambian de medio, una fibra óptica, unas rendijas con su pantalla y el
// espectro electromagnético. Los ángulos salen de los índices de refracción; no se escriben a mano.
import { board, f1 } from './board.js';

const rad = (/** @type {number} */ deg) => (deg * Math.PI) / 180;
const deg = (/** @type {number} */ r) => (r * 180) / Math.PI;

/** El ángulo refractado, en grados, o `null` si hay reflexión total. @param {number} n1 @param {number} n2 @param {number} angle */
export function refract(n1, n2, angle) {
	const s = (n1 / n2) * Math.sin(rad(angle));
	return s > 1 ? null : deg(Math.asin(s));
}

const comma = (/** @type {number} */ n, places = 1) => String(Number(n.toFixed(places))).replace('.', ',');

/** `tipo: rayos`: un rayo que atraviesa unas capas. @param {any} d @param {'es' | 'en'} lang */
export function drawRays(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	const media = d.medios;
	const height = d.alto ?? 110;
	const width = d.ancho ?? 380;
	const flip = d.haciaArriba ? -1 : 1;
	const told = [];
	const labels = d.angulos ?? [];
	/** Las capas, en el orden en que las recorre el rayo; la primera acaba en y = 0. */
	media.forEach((/** @type {any} */ m, /** @type {number} */ i) => {
		const top = (i - 1) * height;
		b.rect(0, flip > 0 ? top : -top - height, width, height, `fis-medio fis-medio-${i % 3}`, 'under');
		const n = m.n && !m.sinIndice ? `${m.nombre ? ' ' : ''}(n = ${comma(m.n, 3)})` : '';
		b.text(`${m.nombre ? b.say(m.nombre) : ''}${n}`, width - 8, flip * (top + (flip > 0 ? height - 9 : 14)), 'end', 'fis-nota', 13);
	});
	let angle = d.angulo;
	const reach = height - 12;
	let x = d.x ?? width * 0.42;
	let y = 0;
	const start = [x - Math.min(reach * Math.tan(rad(angle)), x - 8), 0];
	start[1] = -(x - start[0]) / Math.tan(rad(angle)) || -reach;
	const F = (/** @type {number[]} */ p) => [p[0], p[1] * flip];
	const ray = (/** @type {number[]} */ p, /** @type {number[]} */ q, weak = false) => {
		b.line([F(p), F(q)], weak ? 'fis-rayo fis-rayo-debil' : 'fis-rayo');
		const m = [p[0] + (q[0] - p[0]) * 0.58, p[1] + (q[1] - p[1]) * 0.58];
		const [a, z] = [F(p), F(q)];
		b.head(...(/** @type {[number, number]} */ (F(m))), Math.atan2(z[1] - a[1], z[0] - a[0]), 'fis-punta fis-punta-rayo', 10);
	};
	const mark = (/** @type {number} */ side, /** @type {number} */ dir, /** @type {number} */ value, /** @type {string | null | undefined} */ label) => {
		if (label === null || label === undefined || value < 3) return;
		const r = value > 25 ? 30 : 42;
		const pts = Array.from({ length: 16 }, (_, i) => rad((value * i) / 15)).map((t) => F([x + dir * r * Math.sin(t), y + side * r * Math.cos(t)]));
		b.line(pts, 'fis-linea');
		// Si el ángulo es pequeño, su valor no cabe dentro: va por fuera del rayo.
		const small = value < 42;
		const m = rad(small ? value + 13 : value / 2);
		const far = small ? r + 2 : r + 14;
		const at = F([x + dir * far * Math.sin(m), y + side * far * Math.cos(m)]);
		b.text(label === '=' ? `${comma(value)}°` : label, at[0], at[1] + 5, small ? (dir > 0 ? 'start' : 'end') : 'middle');
	};
	const normal = () => b.line([F([x, y - reach * 0.72]), F([x, y + (media.length > 1 ? reach * 0.72 : 0)])], 'fis-guia');
	ray(start, [x, y]);
	let k = 0;
	for (let i = 0; i < media.length; i++) {
		const next = media[i + 1];
		normal();
		if (i === 0) mark(-1, -1, angle, b.say(labels[k++] ?? '') || null);
		const out = next ? refract(media[i].n, next.n, angle) : null;
		const mirror = i === 0 && d.reflejado;
		if (out === null || mirror) {
			const run = Math.min(reach * Math.tan(rad(angle)), width - x - 8);
			ray([x, y], [x + run, y - (run / Math.tan(rad(angle)) || reach)], out !== null);
			mark(-1, 1, angle, b.say(labels[k++] ?? '') || null);
		}
		if (out === null) {
			if (!next) {
				// Sin otro medio detrás, es un espejo.
				b.line([F([0, y]), F([width, y])], 'fis-placa');
				told.push(es ? `Se refleja en un espejo con ${comma(angle)}°` : `It is reflected by a mirror at ${comma(angle)}°`);
			} else told.push(es ? 'Hay reflexión total: no pasa al segundo medio' : 'There is total internal reflection: it does not enter the next medium');
			break;
		}
		told.push(es ? `Pasa al medio ${i + 2} con ${comma(out)}°` : `It enters medium ${i + 2} at ${comma(out)}°`);
		mark(1, 1, out, b.say(labels[k++] ?? '') || null);
		const last = i + 1 === media.length - 1;
		const drop = last ? reach : height;
		const run = Math.min(drop * Math.tan(rad(out)), width - x - 6);
		const q = [x + run, y + (run / Math.tan(rad(out)) || drop)];
		ray([x, y], q);
		if (last) break;
		if (Math.abs(q[1] - y - height) > 1) throw new Error('Rayos: el rayo se sale por un lado antes de llegar a la capa siguiente.');
		[x, y] = q;
		angle = out;
	}
	const intro = es ? `Un rayo de luz llega a la superficie con un ángulo de incidencia de ${comma(d.angulo)}°.` : `A light ray reaches the surface at an angle of incidence of ${comma(d.angulo)}°.`;
	return b.svg(d.descripcion ? b.say(d.descripcion) : `${intro} ${told.join('. ')}.`);
}

/** `tipo: fibra`: un rayo que entra en una fibra y rebota (o se escapa). @param {any} d @param {'es' | 'en'} lang */
export function drawFibre(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	const outside = d.fuera ?? 1;
	const inner = /** @type {number} */ (refract(outside, d.nucleo, d.angulo));
	const wall = 90 - inner;
	const critical = deg(Math.asin(d.revestimiento / d.nucleo));
	const kept = wall > critical;
	const [x0, x1] = [110, 110 + (d.largo ?? 330)];
	const [core, clad] = [64, 24];
	b.rect(x0, -core / 2 - clad, x1 - x0, clad, 'fis-medio fis-medio-1', 'under');
	b.rect(x0, core / 2, x1 - x0, clad, 'fis-medio fis-medio-1', 'under');
	b.rect(x0, -core / 2, x1 - x0, core, 'fis-medio fis-medio-2', 'under');
	b.text(es ? 'revestimiento' : 'cladding', x1 - 6, -core / 2 - 8, 'end', 'fis-nota', 13);
	b.text(es ? 'núcleo' : 'core', x1 - 6, core / 2 - 8, 'end', 'fis-nota', 13);
	if (d.indices !== false) {
		b.text(`n = ${comma(d.revestimiento, 3)}`, x0 + 6, core / 2 + 17, 'start', 'fis-nota', 13);
		b.text(`n = ${comma(d.nucleo, 3)}`, x0 + 6, core / 2 - 8, 'start', 'fis-nota', 13);
	}
	b.line([[10, 0], [x1, 0]], 'fis-guia');
	const ray = (/** @type {number[]} */ p, /** @type {number[]} */ q, head = true) => {
		b.line([p, q], 'fis-rayo');
		if (head) b.head(p[0] + (q[0] - p[0]) * 0.55, p[1] + (q[1] - p[1]) * 0.55, Math.atan2(q[1] - p[1], q[0] - p[0]), 'fis-punta fis-punta-rayo', 10);
	};
	const back = Math.min(90, 60 / Math.sin(rad(Math.max(d.angulo, 1))));
	ray([x0 - back * Math.cos(rad(d.angulo)), back * Math.sin(rad(d.angulo))], [x0, 0]);
	const slope = Math.tan(rad(inner));
	let [x, y, dir] = [x0, 0, -1];
	for (let i = 0; i < 40 && x < x1; i++) {
		const dy = dir < 0 ? -core / 2 - y : core / 2 - y;
		const nx = x + Math.abs(dy) / slope;
		if (nx >= x1) {
			ray([x, y], [x1, y + dir * (x1 - x) * slope]);
			break;
		}
		ray([x, y], [nx, y + dy]);
		[x, y] = [nx, y + dy];
		if (!kept) {
			const out = refract(d.nucleo, d.revestimiento, wall) ?? 90;
			ray([x, y], [x + clad * Math.tan(rad(out)), y + dir * clad]);
			break;
		}
		dir = -dir;
	}
	const [ang, ins] = d.angulos ?? [];
	const arc = (/** @type {number} */ side, /** @type {number} */ value, /** @type {string} */ name) => {
		const pts = Array.from({ length: 13 }, (_, i) => rad((value * i) / 12)).map((t) => [x0 + side * 58 * Math.cos(t), -side * 58 * Math.sin(t)]);
		b.line(pts, 'fis-linea');
		// Al otro lado del eje, para que no pise el rayo.
		b.text(name === '=' ? `${comma(value)}°` : name, x0 + side * 62, side * 14 + (side < 0 ? 7 : 3), side < 0 ? 'end' : 'start');
	};
	if (ang) arc(-1, d.angulo, ang);
	if (ins) arc(1, inner, ins);
	const text = es
		? `Una fibra óptica con núcleo de índice ${comma(d.nucleo, 3)} y revestimiento de índice ${comma(d.revestimiento, 3)}. Un rayo entra con ${comma(d.angulo)}° respecto al eje y ${kept ? 'avanza rebotando en las paredes del núcleo' : 'se escapa por el revestimiento'}.`
		: `An optical fibre with a core of index ${comma(d.nucleo, 3)} and cladding of index ${comma(d.revestimiento, 3)}. A ray enters at ${comma(d.angulo)}° to the axis and ${kept ? 'travels along bouncing off the walls of the core' : 'escapes through the cladding'}.`;
	return b.svg(d.descripcion ? b.say(d.descripcion) : text);
}

/** Cuánta luz llega a cada altura de la pantalla, de 0 a 1. `fringe`: distancia entre máximos; `envelope`: al primer mínimo de una rendija. */
export function intensity(/** @type {number} */ y, /** @type {{ slits: number; fringe?: number; envelope?: number }} */ { slits, fringe = 0, envelope = 0 }) {
	const p = envelope ? (Math.PI * y) / envelope : 0;
	const one = Math.abs(p) < 1e-9 ? 1 : (Math.sin(p) / p) ** 2;
	if (slits === 1) return one;
	const q = (Math.PI * y) / fringe;
	const many = Math.abs(Math.sin(q)) < 1e-9 ? 1 : (Math.sin(slits * q) / (slits * Math.sin(q))) ** 2;
	return one * many;
}

/** `tipo: rendijas`: la luz pasa por unas rendijas y dibuja franjas en la pantalla. @param {any} d @param {'es' | 'en'} lang */
export function drawSlits(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	const half = 120;
	const slits = d.rendijas ?? 2;
	const gap = slits === 1 ? 0 : (d.separacion ?? 36);
	const [bx, sx] = [70, 330];
	for (let x = 8; x < bx - 6; x += 14) b.line([[x, -70], [x, 70]], 'fis-campo');
	b.arrow([12, 88], [58, 88], 'a', { size: 8 });
	b.text(es ? 'luz' : 'light', 34, 106, 'middle', 'fis-nota', 13);
	const holes = Array.from({ length: slits }, (_, i) => (i - (slits - 1) / 2) * gap);
	const open = slits === 1 ? 9 : 4;
	let y = -half;
	for (const h of [...holes, null]) {
		const end = h === null ? half : h - open;
		b.rect(bx - 3, y, 6, end - y, 'fis-pared');
		if (h !== null) y = h + open;
	}
	const how = { slits, fringe: d.interfranja, envelope: d.envolvente };
	const cells = 120;
	for (let i = 0; i < cells; i++) {
		const y0 = -half + (2 * half * i) / cells;
		const v = intensity(y0 + half / cells, how);
		if (v > 0.02) b.add(`<rect class="fis-luz" x="${sx}" y="${f1(y0)}" width="12" height="${f1((2 * half) / cells + 0.3)}" fill-opacity="${Math.sqrt(v).toFixed(2)}"/>`);
	}
	b.rect(sx, -half, 12, 2 * half, 'fis-forma-vacia');
	b.line(Array.from({ length: 241 }, (_, i) => -half + i).map((v) => [sx + 20 + 55 * intensity(v, how), v]), 'fis-trazo-b');
	b.text(es ? 'pantalla' : 'screen', sx + 6, -half - 8, 'middle', 'fis-nota', 13);
	b.text(es ? 'intensidad' : 'intensity', sx + 50, half + 16, 'middle', 'fis-nota', 13);
	b.line([[bx, 0], [sx, 0]], 'fis-guia');
	if (d.punto !== undefined) {
		const py = -d.punto;
		for (const h of holes) b.line([[bx, h], [sx, py]], 'fis-rayo');
		b.circle(sx, py, 3.2, 'fis-nudo', 'over');
		b.text('P', sx - 9, py - 7, 'middle', 'fis-nombre');
		if (d.cotaY) {
			b.arrow([sx - 22, 0], [sx - 22, py], 'gris', { both: true, size: 7 });
			b.text(d.cotaY, sx - 28, py / 2 + 5, 'end');
		}
		if (d.angulo) b.text(d.angulo, bx + 74, (74 * py) / (sx - bx) / 2 + 5);
	}
	if (d.cotaD && slits > 1) {
		b.arrow([bx - 14, holes[0]], [bx - 14, holes[1]], 'gris', { both: true, size: 7 });
		b.text(d.cotaD, bx - 20, (holes[0] + holes[1]) / 2 + 5, 'end');
	}
	if (d.cotaL) {
		b.arrow([bx, half + 12], [sx, half + 12], 'gris', { both: true, size: 7 });
		b.text(d.cotaL, (bx + sx) / 2, half + 29);
	}
	for (const m of d.ordenes ?? []) b.text(`m = ${String(m).replace('-', '−')}`, sx + 84, -m * d.interfranja + 5, 'start', 'fis-nota', 13);
	const text = es
		? `La luz llega a una pared con ${slits === 1 ? 'una rendija' : `${slits} rendijas`} y, detrás, a una pantalla. ${slits === 1 ? 'En la pantalla se ve una franja central ancha y otras más débiles a los lados.' : 'En la pantalla se ven franjas claras y oscuras repartidas por igual.'}`
		: `Light reaches a wall with ${slits === 1 ? 'one slit' : `${slits} slits`} and then a screen. ${slits === 1 ? 'The screen shows a wide central band and weaker ones on both sides.' : 'The screen shows evenly spaced bright and dark fringes.'}`;
	return b.svg(d.descripcion ? b.say(d.descripcion) : text);
}

/** `tipo: espectro`: las bandas del espectro electromagnético, por longitud de onda. @param {any} d @param {'es' | 'en'} lang */
export function drawSpectrum(d, lang) {
	const b = board(lang);
	const es = lang === 'es';
	// Límites aproximados, en potencias de diez de la longitud de onda en metros.
	const bands = [
		{ es: 'radio', en: 'radio', from: 3, to: 0 },
		{ es: 'microondas', en: 'microwaves', from: 0, to: -3 },
		{ es: 'infrarrojo', en: 'infrared', from: -3, to: -6.12 },
		{ es: 'visible', en: 'visible', from: -6.12, to: -6.4 },
		{ es: 'ultravioleta', en: 'ultraviolet', from: -6.4, to: -8 },
		{ es: 'rayos X', en: 'X-rays', from: -8, to: -11 },
		{ es: 'rayos gamma', en: 'gamma rays', from: -11, to: -14 },
	];
	const w = 38;
	const X = (/** @type {number} */ e) => (3 - e) * w;
	bands.forEach((band, i) => {
		const visible = band.en === 'visible';
		b.rect(X(band.from), 0, (band.from - band.to) * w, 34, visible ? 'fis-visible' : `fis-medio fis-medio-${i % 2 ? 1 : 2}`);
		const x = (X(band.from) + X(band.to)) / 2;
		if (visible) {
			b.line([[x, -4], [x, -12]], 'fis-linea');
			b.text(band[lang], x, -17, 'middle', 'fis-texto', 13);
		} else if (band.es === 'ultravioleta') {
			b.line([[x + 4, 38], [x + 4, 46]], 'fis-linea');
			b.text(es ? band.es : band.en, x + 4, 59, 'middle', 'fis-texto', 13);
		} else b.text(band[lang], x, 22, 'middle', 'fis-texto', 13);
	});
	for (let e = 3; e >= -13; e -= 2) {
		b.line([[X(e), 70], [X(e), 76]], 'fis-linea');
		b.text(`10^{${e}}`, X(e), 92, 'middle', 'fis-nota', 13);
	}
	b.line([[X(3), 70], [X(-14), 70]], 'fis-linea');
	b.text(es ? 'longitud de onda (m)' : 'wavelength (m)', X(-5), 112, 'middle', 'fis-nota', 13);
	b.arrow([X(-0.5), 132], [X(-9.5), 132], 'a', { size: 8 });
	b.text(es ? 'más frecuencia y más energía por fotón' : 'higher frequency and more energy per photon', X(-5), 150, 'middle', 'fis-nota', 13);
	for (const m of d.marcas ?? []) {
		const x = X(Math.log10(m.onda));
		b.line([[x, -30], [x, 0]], 'fis-guia');
		b.text(m.nombre, x, -36, 'middle', 'fis-texto', 13);
	}
	const text = es
		? 'El espectro electromagnético, de mayor a menor longitud de onda: radio, microondas, infrarrojo, visible, ultravioleta, rayos X y rayos gamma. La frecuencia y la energía de cada fotón crecen en ese mismo orden.'
		: 'The electromagnetic spectrum, from longest to shortest wavelength: radio, microwaves, infrared, visible, ultraviolet, X-rays and gamma rays. Frequency and photon energy increase in that same order.';
	return b.svg(d.descripcion ? b.say(d.descripcion) : text);
}
