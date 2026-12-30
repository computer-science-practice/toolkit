// @ts-check
// Dibuja un diagrama de secuencia de UML (ver `schema.js`) y lo cuenta con palabras. Cada participante
// tiene su línea de vida, los mensajes bajan en orden y las barras de activación salen solas: una
// llamada activa a quien la recibe hasta que responde o hasta que vuelve a hablar quien la hizo. Por
// eso un mensaje de alguien que no está activo es un error: nadie le ha llamado.
import { canvas, MARGIN } from './canvas.js';
import { pick, textWidth } from './text.js';

const HEAD = 32;
const FIGURE = 62;
const STEP = 36;
const BAR = 10;
const MIN_GAP = 40;
const LABEL = 'uml-label uml-halo';

const WORDS = {
	es: { takes: 'Participantes', calls: 'llama a', itself: 'se llama a sí mismo', sends: 'envía a', answers: 'responde a', creates: 'crea', destroys: 'destruye', with: 'con', opt: 'Solo si', alt: 'Si', loop: 'Se repite', orElse: 'Si no', otherwise: 'si no', end: 'Fin del marco', and: 'y', lost: 'no llega' },
	en: { takes: 'Participants', calls: 'calls', itself: 'calls itself', sends: 'sends', answers: 'answers', creates: 'creates', destroys: 'destroys', with: 'with', opt: 'Only if', alt: 'If', loop: 'Repeats', orElse: 'Otherwise', otherwise: 'else', end: 'End of the frame', and: 'and', lost: 'it does not arrive' },
};

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 */
export function drawSequence(diagram, lang) {
	const t = WORDS[lang];
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const fail = (/** @type {string} */ why) => {
		throw new Error(`Diagrama de secuencia: ${why}.`);
	};
	const c = canvas();

	/** @type {Map<string, any>} */
	const people = new Map();
	for (const [id, p] of Object.entries(diagram.participantes)) {
		const name = say(typeof p === 'string' ? p : p.nombre);
		const actor = typeof p !== 'string' && Boolean(p.actor);
		const w = Math.max(actor ? 40 : 60, textWidth(name, { bold: !actor }) + (actor ? 0 : 22));
		people.set(id, { id, i: people.size, name, actor, w, bars: [], top: 0, end: 0, created: false, gone: false });
	}
	const who = (/** @type {string} */ id) => people.get(id) ?? fail(`no existe el participante "${id}"`);
	const list = [...people.values()];

	// Primera pasada: el orden de los mensajes, con los marcos abiertos en una lista plana.
	/** @type {any[]} */
	const events = [];
	let deepest = 0;
	/** @param {any[]} items @param {any[]} frames */
	const flatten = (items, frames) => {
		for (const m of items) {
			if (m.marco) {
				if (m.marco !== 'alt' && m.partes.length !== 1) fail(`un marco "${m.marco}" tiene una sola parte`);
				if (m.marco === 'alt' && m.partes.length < 2) fail('un marco "alt" tiene al menos dos partes');
				const frame = { kind: m.marco, guards: m.partes.map((/** @type {any} */ p) => say(p.guarda)), depth: frames.length, inner: 0, from: Infinity, to: -1, cuts: /** @type {number[]} */ ([]) };
				deepest = Math.max(deepest, frames.length + 1);
				for (const f of frames) f.inner = Math.max(f.inner, frame.depth - f.depth);
				events.push({ open: frame });
				m.partes.forEach((/** @type {any} */ p, /** @type {number} */ i) => {
					if (i) events.push({ cut: frame, part: i });
					flatten(p.mensajes, [...frames, frame]);
				});
				events.push({ close: frame });
				continue;
			}
			const [from, to] = [who(m.de), who(m.a)];
			for (const f of frames) {
				f.from = Math.min(f.from, from.i, to.i);
				f.to = Math.max(f.to, from.i, to.i);
			}
			if (m.tipo === 'crear') {
				if (to.created || from === to) fail(`"${m.a}" no se puede crear ahí`);
				to.created = true;
			}
			if (m.pierde && (from === to || m.tipo === 'crear' || m.tipo === 'destruir')) fail(`el mensaje "${say(m.texto)}" no se puede perder`);
			events.push({ from, to, text: say(m.texto), kind: m.tipo ?? 'llamada', lost: m.pierde });
		}
	};
	flatten(diagram.mensajes, []);

	// Las columnas: tan juntas como dejen los nombres y los textos de los mensajes.
	const gaps = list.slice(1).map((p, i) => Math.max(MIN_GAP + 40, (list[i].w + p.w) / 2 + 24));
	const span = (/** @type {number} */ a, /** @type {number} */ b) => gaps.slice(a, b).reduce((s, g) => s + g, 0);
	const calls = events.filter((e) => e.from);
	for (const e of [...calls].sort((a, b) => Math.abs(a.from.i - a.to.i) - Math.abs(b.from.i - b.to.i))) {
		const [a, b] = [Math.min(e.from.i, e.to.i), Math.max(e.from.i, e.to.i)];
		const text = textWidth(e.text, { size: 13 });
		if (a === b) {
			if (a < gaps.length) gaps[a] = Math.max(gaps[a], text + 62);
			continue;
		}
		const need = text + 30 + (e.kind === 'crear' ? e.to.w / 2 : 0) - span(a, b);
		if (need > 0) for (let i = a; i < b; i++) gaps[i] += need / (b - a);
	}
	const side = deepest * 10;
	const x0 = MARGIN + Math.max(list[0].w / 2, deepest ? 22 + side : 0);
	list.forEach((p, i) => (p.x = Math.round(x0 + span(0, i))));

	// Segunda pasada: la altura de cada cosa y las barras de activación.
	const head = list.some((p) => p.actor) ? FIGURE + 20 : HEAD;
	let y = MARGIN + head + 14;
	for (const p of list) p.top = MARGIN;
	/** @type {any[]} */
	let stack = [];
	let started = false;
	const close = (/** @type {any} */ bar, /** @type {number} */ at) => (bar.y1 = Math.max(bar.y1, at));
	const activate = (/** @type {any} */ p, /** @type {number} */ at) => {
		const bar = { p, y0: at, y1: at, level: stack.filter((b) => b.p === p).length };
		p.bars.push(bar);
		stack.push(bar);
		return bar;
	};
	/** @type {(() => void)[]} */
	const later = [];
	// Con mensajes que no esperan respuesta, quien ya ha trabajado puede seguir por su cuenta más tarde.
	const async = events.some((e) => e.kind === 'asincrono');
	const edge = (/** @type {any} */ p, /** @type {any} */ bar, /** @type {number} */ dir) => p.x + (bar ? bar.level * 5 + (dir * BAR) / 2 : 0);
	for (const e of events) {
		if (e.open) {
			e.open.y0 = y + 4;
			e.open.stack = [...stack];
			y += 34;
		} else if (e.cut) {
			for (const b of stack) if (!e.cut.stack.includes(b)) close(b, y);
			stack = [...e.cut.stack];
			e.cut.cuts.push(y + 12);
			y += 34;
		} else if (e.close) {
			for (const b of stack) if (!e.close.stack.includes(b)) close(b, y);
			stack = stack.filter((b) => e.close.stack.includes(b));
			e.close.y1 = y + 12;
			y += 20;
		} else {
			const { from, to, text, kind } = e;
			if (from.gone || to.gone) fail(`"${(from.gone ? from : to).id}" ya se ha destruido`);
			// Quien habla tiene que estar activo; las llamadas de dentro ya han terminado.
			if (!stack.some((b) => b.p === from)) {
				if (stack.length && started && from !== stack[0].p && !from.actor && !(async && from.bars.length)) fail(`"${from.id}" envía "${text}" sin que nadie le haya llamado`);
				for (const b of stack) close(b, y);
				stack = [];
				// Si acaba de recibir un mensaje, sigue en la misma barra.
				const last = from.bars[from.bars.length - 1];
				if (async && last && last.y1 >= y + 6) stack.push(last);
				else activate(from, y + 14);
			}
			started = true;
			while (stack[stack.length - 1].p !== from) close(/** @type {any} */ (stack.pop()), y);
			const mine = stack[stack.length - 1];
			y += STEP;
			const at = y;
			const dashed = kind === 'respuesta' || kind === 'crear';
			if (from === to) {
				if (kind !== 'llamada') fail(`un participante solo se llama a sí mismo: "${text}"`);
				const bar = activate(to, at + 12);
				const [x1, x2] = [edge(from, mine, 1), edge(to, bar, 1)];
				later.push(() => {
					c.line([[x1, at], [x2 + 22, at], [x2 + 22, at + 12], [x2, at + 12]]);
					tip([x2, at + 12], [-1, 0], true);
					c.label(text, x2 + 28, at + 5, 'start', LABEL);
				});
				y += 14;
				close(bar, y);
				continue;
			}
			const dir = to.x > from.x ? 1 : -1;
			let x2 = to.x;
			if (e.lost && kind !== 'respuesta') {
				// No llega: quien tenía que recibirlo no hace nada.
			} else if (kind === 'crear') {
				if (to.bars.length) fail(`"${to.id}" recibe un mensaje antes de crearse`);
				to.top = at - HEAD / 2;
				x2 = to.x - (dir * to.w) / 2;
				y += 10;
			} else if (kind === 'respuesta') {
				const target = [...stack].reverse().find((b) => b.p === to);
				if (!target) fail(`"${from.id}" responde a "${to.id}", que no le había llamado`);
				while (stack[stack.length - 1] !== target) close(/** @type {any} */ (stack.pop()), at);
				x2 = edge(to, target, -dir);
			} else if (kind === 'asincrono') {
				// Quien lo recibe empieza a trabajar, y quien lo envía sigue sin esperar: no queda debajo en la pila.
				const bar = activate(to, at);
				stack.pop();
				bar.y1 = at + STEP * 0.7;
				x2 = edge(to, bar, -dir);
			} else if (kind === 'destruir') {
				to.gone = true;
				to.end = at;
			} else {
				if (to.created && to.top === MARGIN) fail(`"${to.id}" recibe un mensaje antes de crearse`);
				x2 = edge(to, activate(to, at), -dir);
			}
			const x1 = edge(from, mine, dir);
			if (e.lost) {
				// Se corta antes de llegar, con un aspa.
				const cut = Math.round(x1 + (x2 - x1) * 0.8);
				later.push(() => {
					c.line([[x1, at], [cut, at]], dashed);
					c.over.push(`<path class="uml-line" d="M${cut - 6} ${at - 6}l12 12M${cut + 6} ${at - 6}l-12 12"/>`);
					c.label(text, (x1 + x2) / 2, at - 9, 'middle', LABEL);
				});
			} else
			later.push(() => {
				c.line([[x1, at], [x2, at]], dashed);
				tip([x2, at], [dir, 0], kind === 'llamada' || kind === 'destruir');
				if (kind === 'destruir') c.over.push(`<path class="uml-line" d="M${to.x - 8} ${at - 8}l16 16M${to.x + 8} ${at - 8}l-16 16"/>`);
				c.label(text, (x1 + x2) / 2, at - 7, 'middle', LABEL);
			});
			// La barra de quien llama acaba después que la de aquel a quien llama.
			stack.forEach((b, i) => close(b, at + 12 + (stack.length - 1 - i) * 5));
		}
	}
	y = Math.max(y + 14, ...(async ? list : []).flatMap((p) => p.bars.map((/** @type {any} */ b) => b.y1 + 4)));
	for (const b of stack) close(b, y - 4);
	/** Punta rellena (una llamada) o abierta (una respuesta, una creación o un mensaje que no espera). */
	function tip(/** @type {number[]} */ to, /** @type {number[]} */ d, /** @type {boolean} */ full) {
		if (!full) return c.arrow(to, d);
		const bx = to[0] - d[0] * 11;
		c.over.push(`<polygon class="uml-composicion" points="${bx},${to[1] - 5} ${to[0]},${to[1]} ${bx},${to[1] + 5}"/>`);
	}

	// Las líneas de vida, debajo; encima, las barras, los mensajes, los nombres y los marcos.
	const end = y + 8;
	for (const p of list) c.line([[p.x, p.created ? p.top + HEAD : MARGIN + head], [p.x, p.gone ? p.end : end]], true);
	for (const p of list) for (const b of [...p.bars].sort((m, n) => m.level - n.level)) c.over.push(`<rect class="uml-head" x="${p.x + b.level * 5 - BAR / 2}" y="${b.y0}" width="${BAR}" height="${Math.max(10, b.y1 - b.y0)}"/>`);
	for (const draw of later) draw();
	for (const p of list) {
		if (p.actor) {
			const top = p.top + head - FIGURE - 20;
			c.over.push(`<circle class="uml-box" cx="${p.x}" cy="${top + 9}" r="9"/>`);
			c.over.push(`<path class="uml-line" d="M${p.x} ${top + 18}v20M${p.x - 15} ${top + 25}h30M${p.x - 12} ${top + 57}l12 -19l12 19"/>`);
			c.label(p.name, p.x, top + FIGURE + 12, 'middle', 'uml-attribute', 14);
		} else {
			const top = p.created ? p.top : p.top + head - HEAD;
			c.over.push(`<rect class="uml-head" x="${p.x - p.w / 2}" y="${top}" width="${p.w}" height="${HEAD}"/>`);
			c.label(p.name, p.x, top + 21, 'middle', 'uml-name', 14);
		}
		c.grow(p.x + p.w / 2, end);
	}
	for (const { open: f } of events) {
		if (!f) continue;
		if (f.to < 0) fail(`un marco "${f.kind}" sin mensajes`);
		const pad = 22 + f.inner * 10;
		const left = list[f.from].x - pad;
		const tab = textWidth(f.kind, { size: 13, bold: true }) + 18;
		const guards = f.guards.map((/** @type {string} */ g) => (g ? `[${g}]` : ''));
		const wide = Math.max(tab + 8 + textWidth(guards[0], { size: 13 }), ...guards.slice(1).map((/** @type {string} */ g) => 8 + textWidth(g, { size: 13 }))) + 10;
		// Un mensaje a uno mismo sobresale por la derecha: el marco lo abarca.
		const own = Math.max(0, ...calls.filter((e) => e.from === e.to && e.from.i === f.to).map((e) => textWidth(e.text, { size: 13 }) + 44));
		const born = Math.max(0, ...calls.filter((e) => e.kind === 'crear' && e.to.i === f.to && e.to.top > f.y0 && e.to.top < f.y1).map((e) => e.to.w / 2 + 10 + f.inner * 10));
		const right = Math.max(left + wide, list[f.to].x + Math.max(pad, own, born));
		c.over.push(`<rect class="uml-line" x="${left}" y="${f.y0}" width="${right - left}" height="${f.y1 - f.y0}"/>`);
		c.over.push(`<path class="uml-box" d="M${left} ${f.y0}h${tab}v12l-8 8h${8 - tab}z"/>`);
		c.label(f.kind, left + 7, f.y0 + 15, 'start', 'uml-name', 13);
		c.label(guards[0], left + tab + 8, f.y0 + 15, 'start', LABEL);
		f.cuts.forEach((/** @type {number} */ at, /** @type {number} */ i) => {
			c.line([[left, at], [right, at]], true);
			c.label(guards[i + 1], left + 8, at + 17, 'start', LABEL);
		});
		c.grow(right, f.y1);
	}
	return c.svg(describe());

	function describe() {
		const all = (/** @type {string[]} */ items) => items.join(', ').replace(/, ([^,]*)$/, ` ${t.and} $1`);
		const parts = [`${t.takes}: ${all(list.map((p) => p.name))}`];
		for (const e of events) {
			if (e.open) parts.push(`${t[/** @type {'opt' | 'alt' | 'loop'} */ (e.open.kind)]}${e.open.guards[0] ? ` [${e.open.guards[0]}]` : ''}`);
			else if (e.cut) parts.push(e.cut.guards[e.part] && e.cut.guards[e.part] !== t.otherwise ? `${t.alt} [${e.cut.guards[e.part]}]` : t.orElse);
			else if (e.close) parts.push(t.end);
			else {
				const { from, to, text, kind } = e;
				if (from === to) parts.push(`${from.name} ${t.itself}: ${text}`);
				else if (kind === 'respuesta') parts.push(`${from.name} ${t.answers} ${to.name}${text ? `: ${text}` : ''}`);
				else if (kind === 'asincrono') parts.push(lang === 'en' ? `${from.name} ${t.sends} ${to.name} a message: ${text}` : `${from.name} ${t.sends} ${to.name} un mensaje: ${text}`);
				else if (kind === 'crear') parts.push(`${from.name} ${t.creates} ${to.name}${text ? ` ${t.with} ${text}` : ''}`);
				else if (kind === 'destruir') parts.push(`${from.name} ${t.destroys} ${to.name}`);
				else parts.push(`${from.name} ${t.calls} ${to.name}: ${text}`);
				if (e.lost) parts[parts.length - 1] += ` (${t.lost})`;
			}
		}
		return `${parts.join('. ')}.`;
	}
}
