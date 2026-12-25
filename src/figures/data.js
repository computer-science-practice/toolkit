// @ts-check
// Figuras de estadística, dibujadas como SVG al compilar: el navegador no ejecuta nada. Las usan el
// componente `Datos.astro` (teoría) y las figuras de los ejercicios (`figura: { datos: { … } }`, ver `index.js`).
// Todas llevan `descripcion` (para quien no las ve, obligatoria), `tipo` y, si se quiere, `pie`:
//
// - `tipo: barras`: `categorias` (los nombres), `series` ([{ nombre?, valores }]; con más de una, barras
//   agrupadas y leyenda), `ejeY?` (nombre), `cifras: false` para no escribir el valor de cada barra.
// - `tipo: histograma`: `limites` (los n + 1 extremos de los intervalos, que pueden ser de distinta
//   anchura) y `alturas` (n), `ejeX?`, `ejeY?`, `cifras: true` para escribir cada altura.
// - `tipo: caja`: `cajas` ([{ nombre?, min, q1, mediana, q3, max, atipicos? }]; `min` y `max` son los
//   extremos de los bigotes), `eje?` (nombre) y `rango?` ([desde, hasta]).
// - `tipo: arbol`: `ramas` ([{ nombre, p, ramas?, final? }], de uno a tres niveles): la probabilidad se
//   escribe sobre la rama y `final`, al terminar. `p` y `final` son textos, así que valen "?" o "1/3".
// - `tipo: venn`: dos sucesos, `nombres` (['A', 'B'] por defecto), `valores?` ({ a, ab, b, fuera }: solo A,
//   los dos, solo B, ninguno) y `sombra?` (lista de esas regiones).
//
// Los números llevan coma decimal en los dos idiomas, como en el resto de la web.
import { renderMathText } from '../math/index.js';
import { textWidth } from './uml/text.js';

const ANCHO = 480;
const escape = (/** @type {unknown} */ text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r = (/** @type {number} */ n) => Math.round(n * 100) / 100;

/** Un número con coma decimal y espacio de miles desde 10 000. */
function cifra(/** @type {number | string} */ n) {
	if (typeof n === 'string') return n;
	const [ent, dec] = String(Math.round(Math.abs(n) * 1e4) / 1e4).split('.');
	const miles = ent.length > 4 ? ent.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') : ent;
	return (n < 0 ? '−' : '') + miles + (dec ? `,${dec}` : '');
}

const texto = (/** @type {number} */ x, /** @type {number} */ y, /** @type {unknown} */ t, ancla = 'middle', clase = '') =>
	`<text x="${r(x)}" y="${r(y)}" text-anchor="${ancla}"${clase ? ` class="${clase}"` : ''}>${escape(t)}</text>`;
const linea = (/** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ x2, /** @type {number} */ y2, clase = '') =>
	`<line x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"${clase ? ` class="${clase}"` : ''} />`;

/** Marcas redondas (1, 2 o 5 por una potencia de 10) que cubren de `a` a `b`, unas cinco. */
function marcas(/** @type {number} */ a, /** @type {number} */ b) {
	const bruto = (b - a) / 5;
	const base = 10 ** Math.floor(Math.log10(bruto));
	const paso = base * ([1, 2, 5].find((m) => m * base >= bruto - 1e-12) ?? 10);
	const lista = [];
	for (let v = Math.ceil(a / paso - 1e-9) * paso; v <= b + paso * 1e-9; v += paso) lista.push(Math.round(v * 1e6) / 1e6);
	return { paso, lista };
}

/** Parte un nombre en líneas que quepan en `ancho`. */
function lineas(/** @type {string} */ nombre, /** @type {number} */ ancho) {
	/** @type {string[]} */
	const salida = [];
	for (const palabra of String(nombre).split(' ')) {
		const ultima = salida.at(-1);
		if (ultima !== undefined && textWidth(`${ultima} ${palabra}`, { size: 11 }) <= ancho) salida[salida.length - 1] = `${ultima} ${palabra}`;
		else salida.push(palabra);
	}
	return salida;
}

/** @typedef {(motivo: string) => never} Fallo */

/** Ejes con la cuadrícula horizontal, para barras e histogramas: devuelve la escala y las piezas. */
function ejeVertical(/** @type {number} */ maximo, /** @type {string | undefined} */ nombre, /** @type {number} */ alto) {
	const { paso, lista } = marcas(0, maximo);
	const tope = Math.max(maximo, lista.at(-1) ?? 0) === lista.at(-1) ? lista.at(-1) ?? maximo : (lista.at(-1) ?? 0) + paso;
	if (tope !== lista.at(-1)) lista.push(Math.round(tope * 1e6) / 1e6);
	const izquierda = Math.max(28, ...lista.map((v) => textWidth(cifra(v), { size: 11 }) + 12));
	const arriba = 30;
	const py = (/** @type {number} */ v) => alto - (v / tope) * (alto - arriba);
	return {
		izquierda,
		py,
		piezas: [
			'<g class="cuadricula">', ...lista.map((v) => linea(izquierda, py(v), ANCHO - 10, py(v))), '</g><g class="ejes">',
			linea(izquierda, alto, ANCHO - 10, alto), '</g><g class="numeros">', ...lista.map((v) => texto(izquierda - 6, py(v) + 4, cifra(v), 'end')), '</g>',
			nombre ? texto(izquierda - 4, 14, nombre, 'start', 'nombre-eje') : '',
		],
	};
}

function barras(/** @type {any} */ { categorias, series, ejeY, cifras = true }, /** @type {Fallo} */ fallo) {
	if (!categorias?.length || !series?.length) fallo('faltan las categorías o las series');
	for (const s of series) if (s.valores.length !== categorias.length) fallo('cada serie necesita un valor por categoría');
	const alto = 230;
	const { izquierda, py, piezas } = ejeVertical(Math.max(...series.flatMap((/** @type {any} */ s) => s.valores)), ejeY, alto);
	const hueco = (ANCHO - 10 - izquierda) / categorias.length;
	const total = Math.min(hueco * 0.74, 64 * series.length);
	const barra = total / series.length;
	const nombres = categorias.map((/** @type {string} */ c) => lineas(c, hueco - 6));
	categorias.forEach((/** @type {string} */ _, /** @type {number} */ i) => {
		const centro = izquierda + hueco * (i + 0.5);
		series.forEach((/** @type {any} */ s, /** @type {number} */ j) => {
			const [x, v] = [centro - total / 2 + barra * j, s.valores[i]];
			piezas.push(`<rect x="${r(x)}" y="${r(py(v))}" width="${r(barra)}" height="${r(alto - py(v))}" class="poligono c${s.color ?? j}" />`);
			if (cifras) piezas.push(texto(x + barra / 2, py(v) - 5, cifra(v), 'middle', 'cifra'));
		});
		nombres[i].forEach((/** @type {string} */ t, /** @type {number} */ k) => piezas.push(texto(centro, alto + 16 + 13 * k, t)));
	});
	const leyenda = series.length > 1 ? series.map((/** @type {any} */ s, /** @type {number} */ j) => ({ nombre: s.nombre ?? fallo('con varias series, cada una necesita nombre'), color: s.color ?? j })) : [];
	return { alto: alto + 10 + 13 * Math.max(...nombres.map((/** @type {string[]} */ n) => n.length)), piezas, leyenda };
}

function histograma(/** @type {any} */ { limites, alturas, ejeX, ejeY, cifras = false }, /** @type {Fallo} */ fallo) {
	if (limites?.length !== alturas?.length + 1) fallo('un histograma necesita un límite más que alturas');
	if (limites.some((/** @type {number} */ v, /** @type {number} */ i) => i > 0 && v <= limites[i - 1])) fallo('los límites tienen que ir de menor a mayor');
	const alto = 230;
	const { izquierda, py, piezas } = ejeVertical(Math.max(...alturas), ejeY, alto);
	const [a, b] = [limites[0], limites.at(-1)];
	const px = (/** @type {number} */ v) => izquierda + 10 + ((v - a) / (b - a)) * (ANCHO - 30 - izquierda);
	alturas.forEach((/** @type {number} */ h, /** @type {number} */ i) => {
		piezas.push(`<rect x="${r(px(limites[i]))}" y="${r(py(h))}" width="${r(px(limites[i + 1]) - px(limites[i]))}" height="${r(alto - py(h))}" class="poligono c0" />`);
		if (cifras) piezas.push(texto((px(limites[i]) + px(limites[i + 1])) / 2, py(h) - 5, cifra(h), 'middle', 'cifra'));
	});
	let libre = -Infinity;
	for (const v of limites) {
		const medio = textWidth(cifra(v), { size: 11 }) / 2;
		piezas.push(linea(px(v), alto, px(v), alto + 4, 'marca'));
		if (px(v) - medio < libre) continue;
		piezas.push(texto(px(v), alto + 17, cifra(v)));
		libre = px(v) + medio + 6;
	}
	if (ejeX) piezas.push(texto((px(a) + px(b)) / 2, alto + 36, ejeX, 'middle', 'nombre-eje'));
	return { alto: alto + (ejeX ? 44 : 24), piezas };
}

function caja(/** @type {any} */ { cajas, eje, rango }, /** @type {Fallo} */ fallo) {
	if (!cajas?.length) fallo('faltan las cajas');
	for (const c of cajas) {
		const orden = [c.min, c.q1, c.mediana, c.q3, c.max];
		if (orden.some((v, i) => !Number.isFinite(v) || (i > 0 && v < orden[i - 1]))) fallo('en cada caja, min ≤ q1 ≤ mediana ≤ q3 ≤ max');
	}
	const todos = cajas.flatMap((/** @type {any} */ c) => [c.min, c.max, ...(c.atipicos ?? [])]);
	const margen = (Math.max(...todos) - Math.min(...todos)) * 0.06;
	const [a, b] = rango ?? [Math.min(...todos) - margen, Math.max(...todos) + margen];
	const izquierda = Math.max(14, ...cajas.map((/** @type {any} */ c) => (c.nombre ? textWidth(c.nombre, { size: 12 }) + 16 : 0)));
	const px = (/** @type {number} */ v) => izquierda + ((v - a) / (b - a)) * (ANCHO - 16 - izquierda);
	const alto = 14 + 54 * cajas.length;
	const { lista } = marcas(a, b);
	const fuera = lista.filter((v) => px(v) <= ANCHO - 10);
	const piezas = ['<g class="cuadricula">', ...fuera.map((v) => linea(px(v), 8, px(v), alto)), '</g><g class="ejes">', linea(izquierda, alto, ANCHO - 16, alto), '</g><g class="numeros">', ...fuera.map((v) => texto(px(v), alto + 16, cifra(v))), '</g>'];
	cajas.forEach((/** @type {any} */ c, /** @type {number} */ i) => {
		const y = 14 + 54 * i + 20;
		piezas.push(
			`<g class="caja c${c.color ?? i % 4}">`,
			linea(px(c.min), y, px(c.q1), y, 'trazo'), linea(px(c.q3), y, px(c.max), y, 'trazo'),
			linea(px(c.min), y - 8, px(c.min), y + 8, 'trazo'), linea(px(c.max), y - 8, px(c.max), y + 8, 'trazo'),
			`<rect x="${r(px(c.q1))}" y="${y - 15}" width="${r(px(c.q3) - px(c.q1))}" height="30" class="poligono" />`,
			linea(px(c.mediana), y - 15, px(c.mediana), y + 15, 'trazo mediana'),
			...(c.atipicos ?? []).map((/** @type {number} */ v) => `<circle cx="${r(px(v))}" cy="${y}" r="3.5" class="atipico" />`),
			'</g>',
			c.nombre ? texto(izquierda - 10, y + 4, c.nombre, 'end', 'etiqueta-caja') : '',
		);
	});
	if (eje) piezas.push(texto((izquierda + ANCHO) / 2, alto + 35, eje, 'middle', 'nombre-eje'));
	return { alto: alto + (eje ? 42 : 22), piezas };
}

function arbol(/** @type {any} */ { ramas }, /** @type {Fallo} */ fallo) {
	if (!ramas?.length) fallo('faltan las ramas');
	const fondo = (/** @type {any[]} */ rs) => /** @type {number} */ (1 + Math.max(0, ...rs.map((x) => (x.ramas?.length ? fondo(x.ramas) : 0))));
	const niveles = fondo(ramas);
	if (niveles > 3) fallo('un árbol tiene tres niveles como mucho');
	const hojas = (/** @type {any[]} */ rs) => /** @type {any[]} */ (rs.flatMap((x) => (x.ramas?.length ? hojas(x.ramas) : [x])));
	const final = Math.max(0, ...hojas(ramas).map((h) => (h.final === undefined ? 0 : textWidth(String(h.final), { size: 12 }) + 18)));
	const nombre = Math.max(...(function todos(/** @type {any[]} */ rs) { return /** @type {number[]} */ (rs.flatMap((x) => [textWidth(x.nombre, { size: 12 }), ...todos(x.ramas ?? [])])); })(ramas));
	const tramo = (ANCHO - 12 - final - niveles * (nombre + 14)) / niveles;
	if (tramo < 50) fallo('los nombres del árbol son demasiado largos');
	const fila = 34;
	let y = 6;
	/** @type {string[]} */
	const piezas = [];
	/** Dibuja las ramas que salen de `x` y devuelve la altura de su punto de partida. */
	const pinta = (/** @type {any[]} */ rs, /** @type {number} */ x) => {
		/** @type {number[]} */
		const alturas = [];
		for (const rama of rs) {
			const fin = x + tramo;
			let py;
			if (rama.ramas?.length) py = pinta(rama.ramas, fin + nombre + 14);
			else {
				py = y + fila / 2;
				y += fila;
			}
			alturas.push(py);
			piezas.push(texto(fin + 7, py + 4, rama.nombre, 'start', 'etiqueta-caja'));
			if (rama.final !== undefined) piezas.push(texto(ANCHO - 6, py + 4, rama.final, 'end', 'final'));
		}
		const origen = (alturas[0] + alturas[alturas.length - 1]) / 2;
		rs.forEach((rama, i) => {
			piezas.push(linea(x, origen, x + tramo, alturas[i], 'segmento c0'));
			piezas.push(texto(x + tramo * 0.56, origen + (alturas[i] - origen) * 0.56 + (alturas[i] > origen ? 15 : -6), rama.p, 'middle', 'etiqueta'));
		});
		return origen;
	};
	const origen = pinta(ramas, 10);
	piezas.push(`<circle cx="10" cy="${r(origen)}" r="3.5" class="raiz" />`);
	return { alto: y + 6, piezas };
}

const REGIONES = /** @type {Record<string, { d: string; x: number; y: number }>} */ ({
	a: { d: 'M240,57 A78,78 0 1 0 240,175 A78,78 0 0 1 240,57 Z', x: 150, y: 121 },
	ab: { d: 'M240,57 A78,78 0 0 1 240,175 A78,78 0 0 1 240,57 Z', x: 240, y: 121 },
	b: { d: 'M240,57 A78,78 0 1 1 240,175 A78,78 0 0 0 240,57 Z', x: 330, y: 121 },
	fuera: { d: 'M60,8 H420 V212 H60 Z M240,57 A78,78 0 1 0 240,175 A78,78 0 1 0 240,57 Z', x: 390, y: 200 },
});

function venn(/** @type {any} */ { nombres = ['A', 'B'], valores = {}, sombra = [] }, /** @type {Fallo} */ fallo) {
	for (const k of [...Object.keys(valores), ...sombra]) if (!REGIONES[k]) fallo(`la región "${k}" no existe (a, ab, b, fuera)`);
	return {
		alto: 220,
		piezas: [
			...sombra.map((/** @type {string} */ k) => `<path d="${REGIONES[k].d}" class="region c0" fill-rule="evenodd" />`),
			'<rect x="60" y="8" width="360" height="204" class="borde" />',
			'<circle cx="189" cy="116" r="78" class="borde c0" /><circle cx="291" cy="116" r="78" class="borde c0" />',
			texto(120, 44, nombres[0], 'middle', 'nombre-suceso'), texto(360, 44, nombres[1], 'middle', 'nombre-suceso'),
			...Object.entries(valores).map(([k, v]) => texto(REGIONES[k].x, REGIONES[k].y, cifra(/** @type {any} */ (v)), 'middle', 'etiqueta')),
		],
	};
}

const TIPOS = /** @type {Record<string, (datos: any, fallo: Fallo) => { alto: number; piezas: string[]; leyenda?: { nombre: string; color: number }[] }>} */ ({ barras, histograma, caja, arbol, venn });

/** HTML de la figura (`<figure>` con el SVG y, si hay, la leyenda y el pie). */
export function dibujarDatos(/** @type {any} */ props) {
	const { descripcion, tipo, pie } = props;
	if (!descripcion) throw new Error('La figura de datos necesita una descripción.');
	const where = `la figura "${descripcion}"`;
	const fallo = /** @type {Fallo} */ ((motivo) => {
		throw new Error(`En ${where}, ${motivo}.`);
	});
	if (!TIPOS[tipo]) fallo(`el tipo "${tipo}" no existe (${Object.keys(TIPOS).join(', ')})`);
	const { alto, piezas, leyenda = [] } = TIPOS[tipo](props, fallo);
	const svg = `<svg viewBox="0 0 ${ANCHO} ${r(alto)}" role="img" aria-label="${escape(descripcion)}" xmlns="http://www.w3.org/2000/svg">${piezas.join('')}</svg>`;
	const lista = leyenda.map((l) => `<li><span class="muestra cuadro c${l.color}" aria-hidden="true"></span><span>${escape(l.nombre)}</span></li>`).join('');
	const caption = lista || pie ? `<figcaption>${lista ? `<ul class="leyenda">${lista}</ul>` : ''}${pie ? `<p>${renderMathText(pie, { where })}</p>` : ''}</figcaption>` : '';
	return `<figure class="grafica datos">${svg}${caption}</figure>`;
}
