// @ts-check
// Ejercicio de respuesta matemática (`tipo: matematica`), para las asignaturas de matemáticas: el
// alumno escribe un resultado y se corrige por lo que vale (ver answer.js). La asignatura lo añade
// con `exerciseSchema([mathExercise])` y el componente `MathAnswer.astro` (ver el README).
//
//   tipo: matematica
//   respuesta:            # una de estas variantes
//     valor: "3/4"
//     soluciones: ["2", "-3"]          # [] si no tiene solución
//     punto: ["1", "-2"]
//     intervalo: "(-inf; 2] U (3; inf)"
//     matriz: [["1", "2"], ["3", "4"]]
//   variables: [x]        # si la respuesta es una expresión con variables
//   forma: fraccion       # si se pide una forma (ver forms.js)
//   constante: true       # primitivas: vale cualquiera que se diferencie en una constante (con C o sin ella)
//   etiqueta: { es: "$x =$", en: "$x =$" }   # lo que va delante del campo (opcional)
//
// La respuesta se lee y se comprueba su forma al compilar: un error detiene la compilación.

import { z } from 'astro/zod';
import { exerciseFields, text } from '../exercises/index.js';
import { FORMS, exerciseProblem } from './answer.js';

/** Una expresión; un número del YAML (`valor: 5`) se toma como texto. */
const expression = z.preprocess((value) => (typeof value === 'number' ? String(value) : value), z.string().min(1));

export const mathExercise = z
	.object({
		tipo: z.literal('matematica'),
		...exerciseFields,
		respuesta: z
			.object({
				valor: expression.optional(),
				soluciones: z.array(expression).optional(),
				punto: z.array(expression).min(2).optional(),
				intervalo: z.string().min(1).optional(),
				matriz: z.array(z.array(expression).min(1)).min(1).optional(),
			})
			.strict(),
		variables: z.array(z.string().regex(/^[a-z]$/)).default([]),
		forma: z.enum(FORMS).optional(),
		constante: z.boolean().optional(),
		etiqueta: text.optional(),
	})
	.strict()
	.superRefine((exercise, context) => {
		const problem = exerciseProblem(exercise);
		if (problem) context.addIssue({ code: 'custom', path: ['respuesta'], message: problem });
	});
