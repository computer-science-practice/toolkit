// @ts-check
// Ejercicio de construir un diagrama de clases (`tipo: diagrama`): decidir qué es cada palabra del enunciado y
// unir las entidades (o clases). Lo corrige `builder.js`. Un error detiene la compilación.
import { z } from 'astro/zod';
import { exerciseFields } from '../exercises/index.js';
import { problema } from './builder.js';

const diseno = z
	.object({
		/** Los atributos de cada entidad; la clave, con asterisco: `socio: [numero*, nombre]`. Con tipos: `dni:Dni`, `telefono:Telefono [1..*]`. */
		entidades: z.record(z.string(), z.array(z.string())),
		/** "socio 0..* - 1 club"; con `<>-`, composición y la primera es el todo. Sin este campo, no se piden. */
		relaciones: z.array(z.string()).optional(),
	})
	.strict();

export const diagrama = z
	.object({
		tipo: z.literal('diagrama'),
		...exerciseFields,
		/** Las palabras entre las que se elige, con su texto "español|inglés". Las que no salen en la solución no se guardan. */
		palabras: z.record(z.string().regex(/^[a-zA-Z0-9]+$/), z.string().min(1)),
		solucion: diseno,
		/** Otros diseños igual de correctos. */
		alternativas: z.array(diseno).optional(),
		/** Las entidades ya están hechas: solo se piden las relaciones. */
		dado: z.boolean().optional(),
		/** Se puede marcar una relación como composición. */
		composicion: z.boolean().optional(),
		/** Con `clases`, se habla de clases en lugar de entidades y no se marcan claves (modelo del dominio). */
		modelo: z.enum(['entidades', 'clases']).optional(),
		/** Los tipos entre los que se elige el de cada atributo: `{ Nat: Nat, Fecha: Fecha|Date }`. Sin este campo, no se piden. */
		tipos: z.record(z.string().regex(/^[a-zA-Z0-9]+$/), z.string().min(1)).optional(),
		/** Se pide también la multiplicidad de cada atributo: exactamente uno, [0..1], [1..*] o [*]. */
		multiplicidadAtributos: z.boolean().optional(),
	})
	.strict()
	.superRefine((ejercicio, contexto) => {
		const error = problema(/** @type {any} */ (ejercicio));
		if (error) contexto.addIssue({ code: 'custom', path: ['solucion'], message: error });
	});
