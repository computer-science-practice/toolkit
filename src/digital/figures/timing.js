// @ts-check
// Cronograma (`tipo: cronograma`, ver `schema.js`): cómo cambian unas señales con el tiempo. El tiempo va en ciclos; el
// reloj, si se dibuja, sube al comienzo de cada uno.
import { canvas, MARGIN } from '../../figures/uml/canvas.js';
import { pick, textWidth } from '../../figures/uml/text.js';

const HIGH = 20;
const STEP = 38;
const f1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;

/** @param {any} diagram @param {'es' | 'en'} lang */
export function drawTiming(diagram, lang) {
	const say = (/** @type {string} */ t) => pick(String(t), lang);
	const c = canvas();
	const unit = diagram.escala ?? 46;
	const n = diagram.ciclos;
	const rows = [...(diagram.reloj === false ? [] : [{ nombre: 'clk', reloj: true }]), ...diagram.senales];
	const left = MARGIN + Math.max(...rows.map((r) => textWidth(say(r.nombre), { size: 14 }))) + 14;
	const top = MARGIN + (diagram.tiempos ? 18 : 4);
	const right = left + n * unit;
	const bottom = top + rows.length * STEP;
	const told = [];

	if (diagram.marcas !== false) for (let i = 0; i <= n; i++) c.back(`<path class="dig-marca" d="M${f1(left + i * unit)} ${top - 4}V${bottom - 8}"/>`);
	if (diagram.tiempos) for (let i = 0; i < n; i++) c.label(diagram.tiempos === true ? String(i + 1) : say(diagram.tiempos[i] ?? ''), left + (i + 0.5) * unit, top - 8, 'middle', 'dig-nota', 12);

	rows.forEach((row, i) => {
		const y1 = top + i * STEP + 2;
		const y0 = y1 + HIGH;
		c.over.push(`<text class="dig-nombre" x="${left - 10}" y="${y0 - 5}" text-anchor="end">${/^[a-zA-Z]{1,2}\d$/.test(say(row.nombre)) ? `${say(row.nombre)[0]}${say(row.nombre).slice(1, -1)}<tspan dy="4" font-size="70%">${say(row.nombre).at(-1)}</tspan>` : say(row.nombre)}</text>`);
		if (row.reloj) {
			let d = `M${left} ${y0}`;
			for (let k = 0; k < n; k++) d += `V${y1}H${f1(left + (k + 0.5) * unit)}V${y0}H${f1(left + (k + 1) * unit)}`;
			c.over.push(`<path class="dig-onda" d="${d}"/>`);
			return;
		}
		const step = row.paso ?? 1;
		const shift = row.desfase ?? 0;
		/** @type {string[]} */
		const raw = Array.isArray(row.v) ? row.v.map(say) : [...String(row.v)];
		const values = raw.map((v, k) => (v === '.' ? raw.slice(0, k).findLast((/** @type {string} */ w) => w !== '.') ?? '?' : v));
		/** @type {{ v: string; a: number; b: number }[]} */
		const runs = [];
		values.forEach((v, k) => {
			// Con desfase, el primer valor empieza al principio y los demás cambian más tarde.
			const a = k === 0 ? 0 : k * step + shift;
			const b = k === values.length - 1 ? n : (k + 1) * step + shift;
			if (a >= n) return;
			const last = runs.at(-1);
			if (last && last.v === v) last.b = Math.min(b, n);
			else runs.push({ v, a, b: Math.min(b, n) });
		});
		const X = (/** @type {number} */ t) => f1(left + t * unit);
		if (!row.bus) {
			let d = '';
			let level = '';
			for (const r of runs) {
				if (r.v !== '0' && r.v !== '1') {
					c.over.push(`<rect class="dig-duda" x="${X(r.a)}" y="${y1}" width="${f1((r.b - r.a) * unit)}" height="${HIGH}"/>`);
					c.label(r.v, left + ((r.a + r.b) / 2) * unit, y0 - 5, 'middle', 'dig-nota', 12);
					level = '';
					continue;
				}
				const y = r.v === '1' ? y1 : y0;
				d += level ? `V${y}H${X(r.b)}` : `M${X(r.a)} ${y}H${X(r.b)}`;
				level = r.v;
			}
			c.over.push(`<path class="dig-onda" d="${d}"/>`);
		} else {
			for (const r of runs) {
				const [a, b] = [left + r.a * unit, left + r.b * unit];
				const e = 4;
				const cls = r.v === '?' ? 'dig-duda' : 'dig-valor-bus';
				c.over.push(`<path class="${cls}" d="M${f1(a)} ${y1 + HIGH / 2}l${r.a ? e : 0} ${-HIGH / 2}H${f1(b - (r.b < n ? e : 0))}${r.b < n ? `l${e} ${HIGH / 2}l${-e} ${HIGH / 2}` : `V${y0}`}H${f1(a + (r.a ? e : 0))}Z"/>`);
				if (textWidth(r.v, { size: 12 }) > b - a) throw new Error(`Cronograma: "${r.v}" no cabe; sube la escala.`);
				c.label(r.v, (a + b) / 2, y0 - 5.5, 'middle', 'dig-senal', 12);
			}
		}
		told.push(`${say(row.nombre)}: ${values.join(row.bus ? ', ' : ' ')}`);
	});
	c.grow(right, bottom - 8);
	const es = lang === 'es';
	return c.svg(diagram.descripcion ? say(diagram.descripcion) : `${es ? `Cronograma de ${n} ciclos.` : `Timing diagram of ${n} cycles.`} ${told.join('. ')}.`);
}
