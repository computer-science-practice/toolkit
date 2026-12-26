// @ts-check
// Ejercicios: un archivo YAML por ejercicio, en una carpeta por tema
// (`src/content/ejercicios/<tema>/<id>.yaml`). El tema sale de la carpeta. Los textos van en
// los dos idiomas y admiten `fórmulas`, **negrita** y [[conceptos]].
//
// Aquí están los campos comunes y los tipos que sirven a cualquier asignatura (test y respuesta
// corta). Cada asignatura añade los suyos con `exerciseSchema([...])`. En `src/content.config.ts`:
//
//   import { exerciseSchema, exercisesLoader } from '@computer-science-practice/toolkit/exercises';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema() }),

import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** Carpeta de los ejercicios, desde la raíz del proyecto de la asignatura. */
export const EXERCISES_DIR = 'src/content/ejercicios';

/** Dificultades, de menor a mayor. */
export const DIFFICULTIES = /** @type {const} */ (['baja', 'media', 'alta']);

/** Texto en los dos idiomas. */
export const text = z.object({ es: z.string().min(1), en: z.string().min(1) }).strict();

/** Campos que tienen todos los ejercicios, sea cual sea su tipo. */
export const exerciseFields = {
	dificultad: z.enum(DIFFICULTIES),
	/** Conceptos que practica (identificadores de fichas); al menos uno. */
	conceptos: z.array(z.string().regex(/^(?:[a-z0-9-]+\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/)).min(1),
	enunciado: text,
	/** Figura bajo el enunciado (p. ej. una gráfica): la dibuja la asignatura (opción `figures`). */
	figura: z.unknown().optional(),
	/** Pistas graduales: de la más suave a la que casi da la respuesta. */
	pistas: z.array(text).default([]),
	/** Se muestra al acertar o al pedir la solución. */
	explicacion: text,
	/** De dónde sale, si es de un examen real. */
	origen: z.object({ examen: z.string().min(1), anio: z.number().int() }).strict().optional(),
};

/**
 * Test: una o varias opciones correctas; cada opción explica por qué lo es o no. Una opción puede
 * llevar una figura (p. ej. "¿cuál es la gráfica de…?"); entonces las opciones se ven en rejilla.
 */
export const testExercise = z
	.object({
		tipo: z.literal('test'),
		...exerciseFields,
		opciones: z
			.array(z.object({ texto: text, figura: z.unknown().optional(), correcta: z.boolean().default(false), porque: text }).strict())
			.min(2)
			.refine((options) => options.some((option) => option.correcta), 'Al menos una opción tiene que ser correcta.'),
	})
	.strict();

/** Respuesta corta: se acepta cualquiera de las respuestas (sin distinguir mayúsculas, tildes ni espacios). */
export const shortAnswerExercise = z
	.object({
		tipo: z.literal('respuesta-corta'),
		...exerciseFields,
		respuestas: z.object({ es: z.array(z.string().min(1)).min(1), en: z.array(z.string().min(1)).min(1) }).strict(),
	})
	.strict();

/**
 * Esquema de la colección: los tipos comunes y los que añada la asignatura.
 * @param {any[]} [types] Esquemas de los tipos propios, cada uno con `tipo: z.literal('…')`.
 */
export function exerciseSchema(types = []) {
	return z.discriminatedUnion('tipo', [testExercise, shortAnswerExercise, ...types]);
}

/** Tipos que la web no corrige: se escriben y se comparan con un ejemplo, sin "Comprobar". */
export const OPEN_TYPES = /** @type {readonly string[]} */ (['redactar']);

/** Cargador de los ejercicios: `src/content/ejercicios/<tema>/<id>.yaml`. */
export function exercisesLoader() {
	return glob({ pattern: '*/*.{yaml,yml}', base: `./${EXERCISES_DIR}` });
}

/** Carpeta de la configuración de cada tema, desde la raíz del proyecto de la asignatura. */
export const TOPICS_DIR = 'src/content/temas';

/** Cuántos ejercicios de cada nivel. */
const perLevel = z
	.object({
		baja: z.number().int().min(0).default(0),
		media: z.number().int().min(0).default(0),
		alta: z.number().int().min(0).default(0),
	})
	.strict();

/**
 * Configuración de un tema (`src/content/temas/<tema>.yaml`): cuántos ejercicios de cada nivel
 * se sortean en la práctica y cómo es el examen. En `src/content.config.ts`:
 *
 *   temas: defineCollection({ loader: topicsLoader(), schema: topicSchema }),
 */
export const topicSchema = z
	.object({
		practica: perLevel,
		/** Cuántos de escribir (`redactar`) salen en su propia lista (`<ExerciseList escribir />`). */
		escribir: perLevel.optional(),
		/** Examen: cuántas preguntas de cada nivel del tema y cuántas de temas anteriores. */
		examen: perLevel.extend({ anteriores: z.number().int().min(0).default(0) }).optional(),
	})
	.strict();

/** Cargador de la configuración de los temas: un YAML por tema en `src/content/temas/`. */
export function topicsLoader() {
	return glob({ pattern: '*.{yaml,yml}', base: `./${TOPICS_DIR}` });
}

/** Tema de un ejercicio a partir de su id (`tema-1/…` → `tema-1`). */
export const topicOf = (/** @type {string} */ id) => id.split('/')[0];

/** Número de un tema a partir de su carpeta (`tema-3` → 3), para saber cuáles van antes. */
export const topicNumber = (/** @type {string} */ topic) => Number(/(\d+)$/.exec(topic)?.[1] ?? NaN);

/** Nombre del ejercicio dentro de su tema (`tema-1/conectivas` → `conectivas`). */
export const nameOf = (/** @type {string} */ id) => id.split('/').slice(1).join('/');

/** Ancla de un ejercicio en un examen: `pregunta-<tema>-<nombre>`, única en la asignatura. */
export const examAnchor = (/** @type {string} */ id) => `pregunta-${topicOf(id)}-${nameOf(id)}`;

/** Carpeta de los ejercicios sueltos, que el examen trae al empezar (no son páginas para leer). */
export const EXERCISE_FRAGMENTS = '_ejercicios';
