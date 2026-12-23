// @ts-check
// Corrige los ejercicios de construir un diagrama de clases (`tipo: diagrama`) y prepara su dibujo. Lo usan
// el navegador, el esquema de los ejercicios y los generadores.
//
// Un diseño (la solución o una alternativa) se escribe así:
//   entidades: { socio: [numero*, nombre], club: [codigo*] }     el asterisco marca la clave
//   relaciones: ["socio 0..* - 1 club", "club 1 <>- 1..* pista"] con <>-, la primera es el todo de una composición
// Si el ejercicio ofrece `tipos`, cada atributo lleva el suyo tras dos puntos, y con `multiplicidadAtributos`,
// su multiplicidad entre corchetes si no es exactamente uno: `socio: ['dni:Dni', 'telefono:Telefono [1..*]']`.
// La respuesta: { palabras: { socio: { es: 'entidad' }, numero: { es: 'socio', clave: true, tipo: 'Nat', m: '' },
//                 ciudad: { es: 'nada' } }, relaciones: [{ de, a, m: [m1, m2], composicion }] }
import { colocar } from '../figures/uml/layout.js';

/** @typedef {{ de: string; a: string; m: string[]; composicion?: boolean }} Relacion */
/** @typedef {{ es: string; clave?: boolean; tipo?: string; m?: string }} Papel */
/** @typedef {{ palabras: Record<string, Papel>; relaciones: Relacion[] }} Respuesta */
/** @typedef {{ entidades: Record<string, string[]>; relaciones?: string[] }} Diseno */
/**
 * @typedef {{ palabras: Record<string, string>; solucion: Diseno; alternativas?: Diseno[]; dado?: boolean; composicion?: boolean;
 *   modelo?: 'entidades' | 'clases'; tipos?: Record<string, string>; multiplicidadAtributos?: boolean }} Ejercicio
 */
/** @typedef {{ correcta: boolean; nota: number; motivo?: string; detalle?: string[] }} Correccion */

export const MULTIPLICIDADES = ['1', '0..1', '1..*', '0..*'];
/** Cómo se muestra una multiplicidad: en el modelo de clases, "0..*" se escribe "*", como en UML. @param {string} m @param {string} [modelo] */
export const multiplicidadVista = (m, modelo) => (modelo === 'clases' && m === '0..*' ? '*' : m);
/** Las de un atributo; la vacía es "exactamente uno", y no se escribe. */
export const MULTIPLICIDADES_ATRIBUTO = ['', '0..1', '1..*', '*'];
const M = MULTIPLICIDADES.map((m) => m.replace(/[.*]/g, '\\$&')).join('|');
const RELACION = new RegExp(`^(\\S+) (${M}) (-|<>-) (${M}) (\\S+)$`);
const ATRIBUTO = /^([a-zA-Z0-9]+)(\*?)(?::([a-zA-Z0-9]+))?(?: \[(0\.\.1|1\.\.\*|\*)\])?$/;

/** @param {string} texto @returns {Relacion} */
export function leeRelacion(texto) {
	const r = RELACION.exec(texto);
	if (!r) throw new Error(`relación mal escrita: "${texto}"`);
	return { de: r[1], a: r[5], m: [r[2], r[4]], composicion: r[3] === '<>-' };
}

/** @param {string} texto */
export function leeAtributo(texto) {
	const r = ATRIBUTO.exec(texto);
	if (!r) throw new Error(`atributo mal escrito: "${texto}"`);
	return { palabra: r[1], clave: r[2] === '*', tipo: r[3] ?? '', m: r[4] ?? '' };
}

/** Un diseño, escrito como respuesta. Las palabras que no salen en él no se guardan. @param {Ejercicio} ejercicio @param {Diseno} [diseno] @returns {Respuesta} */
export function comoRespuesta(ejercicio, diseno = ejercicio.solucion) {
	/** @type {Record<string, Papel>} */
	const palabras = Object.fromEntries(Object.keys(ejercicio.palabras).map((p) => [p, { es: 'nada' }]));
	for (const [entidad, atributos] of Object.entries(diseno.entidades)) {
		palabras[entidad] = { es: 'entidad' };
		for (const texto of atributos) {
			const a = leeAtributo(texto);
			palabras[a.palabra] = { es: entidad, clave: a.clave, ...(ejercicio.tipos ? { tipo: a.tipo } : {}), ...(ejercicio.multiplicidadAtributos ? { m: a.m } : {}) };
		}
	}
	return { palabras, relaciones: (diseno.relaciones ?? []).map(leeRelacion) };
}

const pareja = (/** @type {Relacion} */ r) => [r.de, r.a].sort().join('|');
const todo = (/** @type {Relacion} */ r) => (r.composicion ? r.de : '');
const numeros = (/** @type {Relacion} */ r) => (r.de === r.a ? [...r.m].sort() : r.de < r.a ? r.m : [r.m[1], r.m[0]]).join(' ');

/** Lo que falla al comparar con un diseño, por partes. @param {Ejercicio} ejercicio @param {Respuesta} bien @param {Respuesta} dada */
function fallos(ejercicio, bien, dada) {
	/** @type {[string, string[]][]} */
	const palabras = [];
	// Primero las entidades: si una está mal, sus atributos también lo estarán.
	const pon = (/** @type {string} */ motivo, /** @type {string[]} */ ...detalle) => palabras.push([motivo, detalle]);
	const todas = Object.entries(bien.palabras);
	for (const [p, b] of todas) if ((b.es === 'entidad') !== (dada.palabras[p].es === 'entidad')) pon(b.es === 'entidad' ? 'es-entidad' : 'no-es-entidad', p);
	for (const [p, b] of todas) {
		const d = dada.palabras[p];
		if (b.es === 'entidad' || d.es === 'entidad' || b.es === d.es) continue;
		pon(b.es === 'nada' ? 'sobra' : d.es === 'nada' ? 'falta' : 'dueno', p);
	}
	for (const [entidad, b] of todas) {
		if (b.es !== 'entidad') continue;
		if (todas.some(([p, x]) => x.es === entidad && dada.palabras[p].es === entidad && Boolean(x.clave) !== Boolean(dada.palabras[p].clave))) pon('clave', entidad);
	}
	// El tipo y la multiplicidad de los atributos que ya están en su sitio.
	const enSuSitio = todas.filter(([p, b]) => b.es !== 'entidad' && b.es !== 'nada' && dada.palabras[p].es === b.es);
	if (ejercicio.tipos) for (const [p, b] of enSuSitio) if ((dada.palabras[p].tipo ?? '') !== b.tipo) pon(dada.palabras[p].tipo ? 'tipo' : 'sin-tipo', p);
	if (ejercicio.multiplicidadAtributos) for (const [p, b] of enSuSitio) if ((dada.palabras[p].m ?? '') !== b.m) pon('multiplicidad-atributo', p);

	/** @type {[string, string[]][]} */
	const relaciones = [];
	const parejas = new Set([...bien.relaciones, ...dada.relaciones].map(pareja));
	for (const p of parejas) {
		const detalle = p.split('|');
		const [b, d] = [bien.relaciones, dada.relaciones].map((lista) => lista.filter((r) => pareja(r) === p));
		const distinto = (/** @type {(r: Relacion) => string} */ f) => b.map(f).sort().join() !== d.map(f).sort().join();
		if (b.length !== d.length) relaciones.push([b.length > d.length ? 'falta-relacion' : 'sobra-relacion', detalle]);
		else if (distinto(todo)) relaciones.push(['composicion', detalle]);
		else if (distinto((r) => `${todo(r)} ${numeros(r)}`)) relaciones.push(['multiplicidad', detalle]);
	}
	return { palabras, relaciones };
}

/**
 * Compara con la solución y con las alternativas, y se queda con la que más se parece. `null` si no hay respuesta.
 * @param {Ejercicio} ejercicio @param {Respuesta} respuesta @returns {Correccion | null}
 */
export function corregir(ejercicio, respuesta) {
	const { dado } = ejercicio;
	const base = comoRespuesta(ejercicio);
	const dada = dado ? { ...respuesta, palabras: base.palabras } : respuesta;
	const decididas = dado ? [] : Object.keys(ejercicio.palabras).filter((p) => dada.palabras[p]?.es);
	const relaciones = dada.relaciones.filter((r) => r.de || r.a || r.m[0] || r.m[1]);
	if (!decididas.length && !relaciones.length) return null;
	if (!dado) {
		const pendiente = Object.keys(ejercicio.palabras).find((p) => !dada.palabras[p]?.es);
		if (pendiente) return { correcta: false, nota: 0, motivo: 'sin-decidir', detalle: [pendiente] };
	}
	const aMedias = dada.relaciones.findIndex((r) => (r.de || r.a || r.m[0] || r.m[1]) && !(r.de && r.a && r.m[0] && r.m[1]));
	if (aMedias >= 0) return { correcta: false, nota: 0, motivo: 'a-medias', detalle: [String(aMedias + 1)] };

	const casos = [ejercicio.solucion, ...(ejercicio.alternativas ?? [])].map((d) => fallos(ejercicio, comoRespuesta(ejercicio, d), { palabras: dada.palabras, relaciones }));
	const cuantos = (/** @type {typeof casos[0]} */ f) => f.palabras.length + f.relaciones.length;
	const mejor = casos.reduce((a, b) => (cuantos(b) < cuantos(a) ? b : a));
	const [primero] = [...mejor.palabras, ...mejor.relaciones];
	if (!primero) return { correcta: true, nota: 1 };
	// Con las dos partes pedidas, acertar las palabras vale la mitad.
	const mitad = !dado && Boolean(ejercicio.solucion.relaciones) && !mejor.palabras.length;
	return { correcta: false, nota: mitad ? 0.5 : 0, motivo: primero[0], detalle: primero[1] };
}

/** El diagrama de una respuesta, como lo pide `drawDiagram`, o `null` si aún no hay entidades. @param {Ejercicio} ejercicio @param {Respuesta} respuesta */
export function dibujo(ejercicio, respuesta) {
	const clases = ejercicio.modelo === 'clases';
	const mayuscula = (/** @type {string} */ t) => t[0].toUpperCase() + t.slice(1);
	const nombre = (/** @type {string} */ p) => ejercicio.palabras[p].split('|').map(mayuscula).join('|');
	const ids = Object.keys(ejercicio.palabras).filter((p) => respuesta.palabras[p]?.es === 'entidad');
	if (!ids.length) return null;
	const relaciones = respuesta.relaciones.filter((r) => ids.includes(r.de) && ids.includes(r.a));
	// La parte de una composición se identifica con la ayuda del todo: su clave es parcial.
	const partes = new Set(relaciones.filter((r) => r.composicion).map((r) => r.a));
	const { en, codos } = colocar(ids, relaciones);
	const marca = (/** @type {string} */ id) => (partes.has(id) ? ' {parcial}| {partial}' : ' {id}').split('|');
	const atributo = (/** @type {string} */ id, /** @type {string} */ p) => {
		const papel = respuesta.palabras[p];
		const [es, ing = es] = ejercicio.palabras[p].split('|');
		const [m, mi = m] = papel.clave ? marca(id) : [''];
		const [te, ti = te] = papel.tipo && ejercicio.tipos?.[papel.tipo] ? ejercicio.tipos[papel.tipo].split('|').map((t) => `: ${t}`) : [''];
		const n = papel.m ? ` [${papel.m}]` : '';
		return `${es}${te}${n}${m}|${ing}${ti}${n}${mi}`;
	};
	return {
		entidades: Object.fromEntries(
			ids.map((id) => {
				const atributos = Object.keys(ejercicio.palabras).filter((p) => respuesta.palabras[p]?.es === id).map((p) => atributo(id, p));
				// Una clase sin atributos se dibuja con su caja de atributos vacía.
				return [id, { nombre: nombre(id), en: en[id], ...(atributos.length || clases ? { atributos } : {}) }];
			}),
		),
		relaciones: relaciones.map((r, i) => ({ de: r.de, a: r.a, m: r.m.map((m) => multiplicidadVista(m, ejercicio.modelo)), ...(r.composicion ? { tipo: 'composicion' } : {}), ...(codos[i] ? { codo: codos[i] } : {}) })),
	};
}

/** Qué falla en la definición de un ejercicio, o `null`. @param {Ejercicio} ejercicio */
export function problema(ejercicio) {
	const { palabras, solucion, alternativas = [], dado, composicion, tipos, multiplicidadAtributos, modelo } = ejercicio;
	if (dado && !solucion.relaciones) return 'con las entidades dadas hay que pedir las relaciones';
	const ids = Object.keys(palabras);
	if (ids.some((p) => ['entidad', 'nada'].includes(p))) return '"entidad" y "nada" no pueden ser palabras';
	if (tipos && Object.keys(tipos).length < 2) return 'hay que ofrecer al menos dos tipos';
	for (const d of [solucion, ...alternativas]) {
		const entidades = Object.keys(d.entidades);
		if (entidades.length > 6) return 'demasiadas entidades';
		let atributos;
		try {
			atributos = Object.values(d.entidades).flat().map(leeAtributo);
		} catch (error) {
			return /** @type {Error} */ (error).message;
		}
		const usadas = [...entidades, ...atributos.map((a) => a.palabra)];
		const rara = usadas.find((p) => !ids.includes(p));
		if (rara) return `"${rara}" no está entre las palabras`;
		if (new Set(usadas).size !== usadas.length) return 'una palabra sale dos veces en el mismo diseño';
		const malTipo = atributos.find((a) => (tipos ? !(a.tipo in tipos) : a.tipo));
		if (malTipo) return tipos ? `"${malTipo.palabra}" no tiene uno de los tipos que se ofrecen` : `"${malTipo.palabra}" lleva tipo y el ejercicio no los pide`;
		const malM = atributos.find((a) => a.m && !multiplicidadAtributos);
		if (malM) return `"${malM.palabra}" lleva multiplicidad y el ejercicio no la pide`;
		if (Boolean(d.relaciones) !== Boolean(solucion.relaciones)) return 'una alternativa pide relaciones y la solución no, o al revés';
		let relaciones;
		try {
			relaciones = (d.relaciones ?? []).map(leeRelacion);
		} catch (error) {
			return /** @type {Error} */ (error).message;
		}
		const suelta = relaciones.flatMap((r) => [r.de, r.a]).find((e) => !entidades.includes(e));
		if (suelta) return `"${suelta}" no es una entidad del diseño`;
		if (!composicion && relaciones.some((r) => r.composicion)) return 'hay una composición y el ejercicio no la ofrece';
		if (modelo === 'clases') {
			if (atributos.some((a) => a.clave)) return 'en un modelo de clases no se marcan claves';
		} else {
			const sinClave = entidades.find((e) => !d.entidades[e].some((a) => leeAtributo(a).clave) && !relaciones.some((r) => r.composicion && r.a === e));
			if (sinClave) return `"${sinClave}" no tiene clave`;
		}
	}
	return null;
}
