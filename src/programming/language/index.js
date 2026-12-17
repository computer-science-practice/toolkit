// @ts-check
// El intérprete de las asignaturas de programación: lee y ejecuta programas en pseudocódigo y en C.
//
//     const { program, errors, warnings } = analyze(texto, 'c');
//     if (program) execute(program, { input: '3 4', record: 500 });
//
// Sin dependencias y sin acceso a nada: un programa solo recibe el texto de entrada y solo devuelve texto.

import { parseC } from './c.js';
import { check } from './check.js';
import { ProgramError } from './errors.js';
import { analyzeFiles, splitFiles } from './files.js';
import { parsePseudocode } from './pseudocode.js';

export { describe, messageKey, ProgramError } from './errors.js';
export { execute } from './run.js';

/**
 * Lee y comprueba un programa. En C puede tener varios archivos (`files.js`). Un error de escritura corta la lectura, así que solo sale uno; los de tipos
 * salen todos, en el orden del programa. Con errores, `program` es `null`.
 * @param {string} source @param {import('./ast.js').Language} language
 * @returns {{ program: import('./ast.js').Program | null; errors: ProgramError[]; warnings: ProgramError[] }}
 */
export function analyze(source, language) {
	try {
		const files = language === 'c' ? splitFiles(source) : null;
		const { program, errors, warnings } = files ? analyzeFiles(source, files) : analyzeOne(language === 'c' ? parseC(source) : parsePseudocode(source));
		errors.sort((a, b) => a.line - b.line || a.column - b.column);
		return { program: errors.length > 0 ? null : program, errors, warnings };
	} catch (error) {
		if (!(error instanceof ProgramError)) throw error;
		return { program: null, errors: [error], warnings: [] };
	}
}

/** @param {import('./ast.js').Program} program */
const analyzeOne = (program) => ({ program, ...check(program) });
