// @ts-check
// Ejercicio de respuesta matemática (`tipo: matematica`), para las asignaturas de matemáticas: el
// alumno escribe un resultado y se corrige por lo que vale (ver answer.js). La asignatura lo añade
// con `exerciseSchema([mathExercise])` y el componente `MathAnswer.astro` (ver el README).
//
//   tipo: matematica
//   respuesta:            # una de estas variantes
//     valor: "3/4"
//     limite: "+inf"      # un número, `+inf`, `-inf` o `no existe`; también, integrales impropias y series
//     soluciones: ["2", "-3"]          # [] si no tiene solución
//     punto: ["1", "-2"]
//     intervalo: "(-inf; 2] U (3; inf)"
//     matriz: [["1", "2"], ["3", "4"]]
//     # Con muchas respuestas válidas: se da una de muestra y se corrige por lo que cumple.
//     base: [["1", "0", "2"], ["0", "1", "1"]]   # vale cualquier base del mismo subespacio
//     ecuaciones: ["x + y = 1", "y - 2z = 0"]    # y cualesquiera con las mismas soluciones
//     parametrica: ["1 + 2t", "-t", "t"]         # todas las soluciones, con los parámetros de `variables`
//   variables: [x]        # si la respuesta es una expresión con variables, y en `ecuaciones` y `parametrica`
//   naturales: [n]        # las variables que solo toman valores naturales: una sucesión, `(-1)^n/n!`
//   complejo: true        # `i` es la unidad imaginaria, o `j` si la respuesta la usa (ver complex.js); con las formas `binomica` y `polar`
//   angulo: true          # un `valor` que es un ángulo: en radianes o en grados (60°), salvo vueltas enteras
//   condicion: ortonormal # lo que además cumple la `base`: ortogonal u ortonormal
//   diagonaliza: [["2", "1"], ["1", "2"]]   # con `matriz`: vale cualquiera que diagonalice a esta
//   forma: fraccion       # si se pide una forma (ver forms.js)
//   decimales: 3          # un resultado aproximado: vale redondeado con 3 decimales, con más o exacto.
//                         # La respuesta se da exacta (`raiz(2)`) o con varios decimales más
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
				limite: expression.optional(),
				soluciones: z.array(expression).optional(),
				punto: z.array(expression).min(2).optional(),
				intervalo: z.string().min(1).optional(),
				matriz: z.array(z.array(expression).min(1)).min(1).optional(),
				base: z.array(z.array(expression).min(2)).min(1).optional(),
				ecuaciones: z.array(expression).min(1).optional(),
				parametrica: z.array(expression).min(2).optional(),
			})
			.strict(),
		variables: z.array(z.string().regex(/^[a-z]$/)).default([]),
		naturales: z.array(z.string()).min(1).optional(),
		forma: z.enum(FORMS).optional(),
		decimales: z.int().min(1).max(8).optional(),
		constante: z.boolean().optional(),
		complejo: z.boolean().optional(),
		angulo: z.boolean().optional(),
		condicion: z.enum(['ortogonal', 'ortonormal']).optional(),
		diagonaliza: z.array(z.array(expression).min(1)).min(1).optional(),
		etiqueta: text.optional(),
	})
	.strict()
	.superRefine((exercise, context) => {
		const problem = exerciseProblem(exercise);
		if (problem) context.addIssue({ code: 'custom', path: ['respuesta'], message: problem });
	});
