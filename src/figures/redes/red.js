// @ts-check
// Esquema de una red (`tipo: red`, ver `schema.js`): equipos con un icono sencillo en una cuadrícula
// (`en: [columna, fila]`, que admite medios), enlaces entre ellos con un texto en el centro y otro en
// cada extremo (la dirección de cada interfaz), y zonas marcadas con un recuadro discontinuo alrededor
// de sus equipos. La descripción en palabras la escribe quien hace la figura.
import { canvas, MARGIN } from '../uml/canvas.js';
import { pick, textWidth } from '../uml/text.js';

const COL = 170;
const ROW = 130;
const ICON = 26; // radio del icono, para cortar los enlaces en su borde
const ZONE = 16; // margen de una zona alrededor de sus equipos

/** Iconos centrados en (0, 0), de unos 52 × 44. */
const ICONS = {
	ordenador: '<rect class="red-equipo" x="-22" y="-20" width="44" height="30" rx="3"/><rect class="red-pantalla" x="-17" y="-15" width="34" height="20" rx="1"/><path class="red-trazo" d="M0 10v7M-11 18h22"/>',
	portatil: '<rect class="red-equipo" x="-18" y="-17" width="36" height="25" rx="3"/><rect class="red-pantalla" x="-14" y="-13" width="28" height="17" rx="1"/><path class="red-equipo" d="M-25 9h50l-4 7h-42z"/>',
	movil: '<rect class="red-equipo" x="-12" y="-22" width="24" height="44" rx="4"/><rect class="red-pantalla" x="-8" y="-16" width="16" height="28" rx="1"/>',
	servidor: '<rect class="red-equipo" x="-17" y="-24" width="34" height="48" rx="3"/><path class="red-trazo" d="M-11 -12h22M-11 0h22M-11 12h22"/>',
	router: '<circle class="red-acento" r="22"/><path class="red-trazo" d="M-13 0h26M0 -13v26M8 -5l5 5-5 5M-8 -5l-5 5 5 5M-5 -8l5 -5 5 5M-5 8l5 5 5 -5"/>',
	switch: '<rect class="red-acento" x="-26" y="-14" width="52" height="28" rx="4"/><path class="red-trazo" d="M-16 -5h30l-5 -4M16 5h-30l5 4"/>',
	'punto-de-acceso': '<rect class="red-acento" x="-18" y="6" width="36" height="13" rx="3"/><path class="red-trazo" d="M-7 -3a10 10 0 0 1 14 0M-13 -9a18 18 0 0 1 26 0M-19 -15a26 26 0 0 1 38 0"/><circle class="red-punto" cx="0" cy="2" r="2.5"/>',
	nube: '<path class="red-nube" d="M-20 16a12 12 0 0 1 -2 -24a14 14 0 0 1 24 -8a12 12 0 0 1 20 8a10 10 0 0 1 2 24z"/>',
};

const WORDS = {
	es: { network: 'Esquema de red' },
	en: { network: 'Network diagram' },
};

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 */
export function drawNetwork(diagram, lang) {
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const c = canvas();
	const top = MARGIN + 24 + (diagram.zonas?.length ? ZONE + 18 : 0);
	const left = MARGIN + 60 + (diagram.zonas?.length ? ZONE : 0);
	/** @type {Map<string, { x: number; y: number; name: string; note: string; below: number; icon: string }>} */
	const nodes = new Map();
	for (const [id, e] of Object.entries(diagram.equipos)) {
		if (!(e.tipo in ICONS)) throw new Error(`Esquema de red: "${id}" es de un tipo que no existe (${e.tipo}).`);
		const name = say(e.nombre);
		const note = say(e.nota);
		const below = 34 + name.split('\n').length * 16 + (note ? note.split('\n').length * 15 : 0);
		nodes.set(id, { x: left + e.en[0] * COL, y: top + e.en[1] * ROW, name, note, below, icon: ICONS[/** @type {keyof typeof ICONS} */ (e.tipo)] });
	}
	const node = (/** @type {string} */ id) => {
		const n = nodes.get(id);
		if (!n) throw new Error(`Esquema de red: no existe el equipo "${id}".`);
		return n;
	};

	// Zonas: un recuadro alrededor de sus equipos, con su nombre arriba.
	for (const zone of diagram.zonas ?? []) {
		const members = zone.equipos.map(node);
		const x0 = Math.min(...members.map((n) => n.x)) - 60 - ZONE;
		const x1 = Math.max(...members.map((n) => n.x)) + 60 + ZONE;
		const y0 = Math.min(...members.map((n) => n.y)) - 30 - ZONE - 14;
		const y1 = Math.max(...members.map((n) => n.y)) + 30 + 40 + ZONE;
		c.back(`<rect class="red-zona" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="10"/>`);
		c.label(say(zone.nombre), x0 + 10, y0 + 17, 'start', 'red-zona-nombre');
		c.grow(x1, y1);
	}

	// Enlaces: del borde de un icono al del otro. Inalámbricos, discontinuos.
	for (const link of diagram.enlaces ?? []) {
		const a = node(link.de);
		const b = node(link.a);
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const len = Math.hypot(dx, dy) || 1;
		const [ux, uy] = [dx / len, dy / len];
		// Si baja bastante, el enlace sale por debajo del nombre y la nota del equipo de arriba.
		const steep = Math.abs(dy) >= Math.abs(dx) * 0.5;
		const p = steep && dy > 0 ? [a.x + (dx / dy) * a.below, a.y + a.below] : [a.x + ux * ICON, a.y + uy * ICON];
		const q = steep && dy < 0 ? [b.x + (dx / dy) * b.below, b.y + b.below] : [b.x - ux * ICON, b.y - uy * ICON];
		c.line([p, q], link.inalambrico);
		// Texto del enlace, al lado de su punto medio (encima si es horizontal, a la derecha si no).
		const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
		const flat = Math.abs(dx) >= Math.abs(dy);
		const lines = say(link.texto).split('\n').filter(Boolean);
		// Encima, tanto más arriba cuanto más inclinado, para que la línea no lo tache.
		const lift = flat ? Math.abs(dy / (dx || 1)) * (Math.max(...lines.map((l) => textWidth(l, { size: 13 }))) / 2 + 4) : 0;
		lines.forEach((line, i) => {
			if (flat) c.label(line, mid[0], mid[1] - 8 - lift - (lines.length - 1 - i) * 15, 'middle');
			else c.label(line, mid[0] + 8, mid[1] + 4 + (i - (lines.length - 1) / 2) * 15, 'start');
		});
		// Lo que se lee en cada extremo: la dirección de la interfaz, cerca del equipo.
		const ends = link.extremos ?? [];
		[
			[ends[0], p, 1],
			[ends[1], q, -1],
		].forEach(([text, at, sign]) => {
			if (!text) return;
			const t = say(text);
			const pos = [at[0] + ux * 14 * sign, at[1] + uy * 14 * sign];
			if (flat) c.label(t, pos[0], pos[1] + 17, sign > 0 ? 'start' : 'end', 'red-direccion', 12);
			else c.label(t, pos[0] - 8, pos[1] + 4, 'end', 'red-direccion', 12);
		});
	}

	// Equipos: el icono, el nombre debajo y una nota (una dirección, por ejemplo) debajo del nombre.
	for (const n of nodes.values()) {
		c.over.push(`<g transform="translate(${n.x} ${n.y})">${n.icon}</g>`);
		c.grow(n.x + 30, n.y + 30);
		n.name.split('\n').forEach((line, i) => c.label(line, n.x, n.y + 44 + i * 16, 'middle', 'red-nombre', 14));
		const below = n.y + 44 + n.name.split('\n').length * 16;
		n.note
			.split('\n')
			.filter(Boolean)
			.forEach((line, i) => c.label(line, n.x, below + i * 15, 'middle', 'red-direccion', 12));
		c.grow(n.x + textWidth(n.name) / 2, n.y);
	}

	const text = say(diagram.descripcion) || WORDS[lang].network;
	return c.svg(text);
}
