// @ts-check
// Objetos de Java en memoria, escritos a mano: las variables de cada método en marcha (la pila) y los
// objetos a los que apuntan, con una flecha por cada referencia; `null` no lleva flecha. Se dibujan con
// el mismo dibujo de la memoria que los programas de C (`programming/figures/memory.js`). Los nombres
// pueden ir en los dos idiomas, "español|inglés", como en los diagramas UML:
//
//   pila:
//     - metodo: main
//       variables:
//         a: { ref: c1 }
//         b: { ref: c1 }
//         n: 3
//         otra|other: null
//   objetos:
//     c1: { clase: Cuenta|Account, campos: { titular|owner: { ref: s1 }, saldo|balance: 150.0 } }
//     s1: { clase: String, valor: '"Ana"' }
//     v1: { clase: 'int[]', elementos: [4, 8, 15] }
import { z } from 'astro/zod';
import { describeMemory, drawMemory } from '../programming/figures/memory.js';
import { pick } from './uml/text.js';

const value = z.union([z.number(), z.string(), z.boolean(), z.null(), z.strictObject({ ref: z.string() })]);

export const objectsSchema = z.strictObject({
	// Del método más antiguo (`main`) al que está en marcha.
	pila: z.array(z.strictObject({ metodo: z.string(), variables: z.record(z.string(), value).optional() })),
	objetos: z
		.record(
			z.string().regex(/^[\w-]+$/),
			z.union([
				// Un objeto con sus atributos.
				z.strictObject({ clase: z.string(), campos: z.record(z.string(), value) }),
				// Un objeto que se muestra con su valor, como un `String`.
				z.strictObject({ clase: z.string(), valor: z.string() }),
				// Un vector.
				z.strictObject({ clase: z.string(), elementos: z.array(value) }),
			]),
		)
		.optional(),
});

const WORDS = { es: { objects: 'Objetos' }, en: { objects: 'Objects' } };

/** Del YAML al dibujo de la memoria. @param {z.infer<typeof objectsSchema>} data @param {'es' | 'en'} lang */
export function objectsPicture(data, lang) {
	const objects = data.objetos ?? {};
	const inside = Object.values(objects).flatMap((object) => ('campos' in object ? Object.values(object.campos) : 'elementos' in object ? object.elementos : []));
	const onStack = data.pila.flatMap((frame) => Object.values(frame.variables ?? {}));
	for (const v of [...onStack, ...inside]) if (v && typeof v === 'object' && !(v.ref in objects)) throw new Error(`Objetos: no existe el objeto "${v.ref}".`);
	/** @param {any} v @param {string} at @returns {import('../programming/language/memory.js').View} */
	const cell = (v, at) => (v && typeof v === 'object' ? { kind: 'cell', at, text: null, to: v.ref, pointer: true } : { kind: 'cell', at, text: v === null ? 'null' : typeof v === 'string' ? pick(v, lang) : String(v), to: null, pointer: false });
	// Para nombrarlos con palabras: "Cuenta", o "Cuenta 1" y "Cuenta 2" si hay más de uno.
	const classes = Object.values(objects).map((object) => pick(object.clase, lang));
	const seen = new Map();
	const names = classes.map((c) => (classes.filter((other) => other === c).length > 1 ? `${c} ${seen.set(c, (seen.get(c) ?? 0) + 1).get(c)}` : c));
	return {
		frames: data.pila.map((frame, i) => ({
			name: pick(frame.metodo, lang),
			variables: Object.entries(frame.variables ?? {}).map(([name, v]) => ({ name: pick(name, lang), view: cell(v, `@${i}.${name}`) })),
		})),
		heap: Object.entries(objects).map(([id, object], index) => {
			const title = pick(object.clase, lang);
			/** @type {{ name: string; view: import('../programming/language/memory.js').View }[]} */
			const fields =
				'campos' in object
					? Object.entries(object.campos).map(([name, v]) => ({ name: pick(name, lang), view: cell(v, `${id}:${name}`) }))
					: 'valor' in object
						? [{ name: '', view: cell(object.valor, `${id}:valor`) }]
						: [{ name: '', view: { kind: 'array', at: `${id}:0`, first: 0, items: object.elementos.map((v, i) => cell(v, `${id}:${i}`)), cut: false } }];
			return { name: names[index], view: { kind: 'record', at: id, title, fields }, alive: true };
		}),
	};
}

/** El SVG de los objetos en memoria. @param {z.infer<typeof objectsSchema>} data @param {'es' | 'en'} lang */
export function drawObjects(data, lang) {
	return drawMemory(/** @type {any} */ (objectsPicture(data, lang)), lang, null, { reserved: WORDS[lang].objects, fit: true });
}

/** Lo mismo, con palabras. @param {z.infer<typeof objectsSchema>} data @param {'es' | 'en'} lang */
export function describeObjects(data, lang) {
	return describeMemory(/** @type {any} */ (objectsPicture(data, lang)), lang, { reserved: WORDS[lang].objects });
}
