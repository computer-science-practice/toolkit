// @ts-check
// Puntuación de la escala SUS: diez respuestas de 1 a 5. En las impares (en positivo) cuenta la respuesta menos 1; en las pares (en
// negativo), 5 menos la respuesta. La suma, por 2,5, va de 0 a 100.

/** @param {number[]} answers @returns {number | undefined} Nada si no hay diez respuestas enteras de 1 a 5. */
export function susScore(answers) {
	if (answers.length !== 10 || !answers.every((a) => Number.isInteger(a) && a >= 1 && a <= 5)) return undefined;
	return answers.reduce((sum, a, i) => sum + (i % 2 ? 5 - a : a - 1), 0) * 2.5;
}
