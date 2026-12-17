// @ts-check
// Ficha de concepto: un recordatorio corto, en un archivo YAML por concepto con los textos en
// los dos idiomas. La explicación completa vive en el temario, que marca dónde explica cada
// concepto con <Explica concepto="…">. El identificador es el nombre del archivo.
//
// En `src/content.config.ts` de la asignatura:
//
//   import { conceptSchema, conceptsLoader } from '@computer-science-practice/toolkit/concepts';
//   conceptos: defineCollection({ loader: conceptsLoader(), schema: conceptSchema }),

import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** Carpeta de las fichas, desde la raíz del proyecto de la asignatura. */
export const CONCEPTS_DIR = 'src/content/conceptos';

/** Tipos de concepto, en el orden en que se presentan. */
export const CONCEPT_TYPES = /** @type {const} */ (['definicion', 'ley', 'regla', 'teorema', 'metodo']);

/** Identificador de concepto: minúsculas, sin tildes y con guiones (como el nombre del archivo). */
export const CONCEPT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const text = z.object({ es: z.string().min(1), en: z.string().min(1) }).strict();

export const conceptSchema = z
	.object({
		nombre: text,
		tipo: z.enum(CONCEPT_TYPES),
		/** Una o dos frases: es lo que se ve en la ventanita al pasar por un enlace. */
		definicion: text,
		formula: z.string().min(1).optional(),
		ejemplo: text.optional(),
		/** Otros nombres, para el buscador. */
		alias: z.object({ es: z.array(z.string()), en: z.array(z.string()) }).strict().optional(),
		/**
		 * Identificadores de otros conceptos. De otra asignatura, `asignatura/id` con el nombre que se enseña, porque
		 * sus fichas no están aquí: `{ id: grafos/algoritmo, nombre: { es: …, en: … } }`.
		 */
		relacionados: z
			.array(
				z.union([
					z.string().regex(/^(?:[a-z0-9-]+\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/),
					z.object({ id: z.string().regex(/^[a-z0-9-]+\/[a-z0-9]+(?:-[a-z0-9]+)*$/), nombre: text }).strict(),
				]),
			)
			.default([]),
		/** Errores típicos al usar el concepto. */
		errores: z.array(text).optional(),
	})
	.strict();

/** Cargador de las fichas: un YAML por concepto en `src/content/conceptos/`. */
export function conceptsLoader() {
	return glob({ pattern: '*.{yaml,yml}', base: `./${CONCEPTS_DIR}` });
}
