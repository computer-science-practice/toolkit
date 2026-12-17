// @ts-check
// Tabla de seguimiento: cada línea que se ejecuta y cómo quedan las variables después. Sale de ejecutar el
// programa con el intérprete, no se escribe a mano.
import { LANGUAGES } from '../exercises/check.js';
import { highlightLines } from '../language/highlight.js';
import { analyze, execute } from '../language/index.js';

const WORDS = {
	es: { line: 'Línea', code: 'Instrucción', output: 'Pantalla', none: 'sin valor', yes: 'sí', no: 'no', table: 'Tabla de seguimiento' },
	en: { line: 'Line', code: 'Instruction', output: 'Screen', none: 'no value', yes: 'yes', no: 'no', table: 'Trace table' },
};
const MAX_ROWS = 60;
const escape = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * Las filas de la tabla. Cada paso guarda el estado de antes, así que el de después está en el siguiente.
 * @param {string} source @param {keyof typeof LANGUAGES} language @param {string} [input]
 */
export function traceRows(source, language, input = '') {
	const { program, errors } = analyze(source, LANGUAGES[language]);
	if (!program) throw errors[0];
	const { steps, output, error, cut } = execute(program, { input, record: MAX_ROWS });
	if (error) throw error;
	if (new Set(steps.map(({ depth }) => depth)).size > 1) throw new Error('Tabla de seguimiento: solo sirve para un programa sin funciones. Para verlas, está <Memoria>.');
	if (cut) throw new Error(`Tabla de seguimiento: el programa da más de ${MAX_ROWS} pasos.`);
	const names = [...new Set(steps.flatMap(({ variables }) => variables.map(({ name }) => name)))];
	const rows = steps.slice(0, -1).map(({ line, kind, result, output: before }, index) => {
		const next = steps[index + 1];
		const values = new Map(next.variables.map(({ name, value }) => [name, value]));
		const old = new Map(steps[index].variables.map(({ name, value }) => [name, value]));
		return {
			line,
			result: kind === 'test' ? result : undefined,
			values: names.map((name) => ({ value: values.get(name), changed: values.get(name) !== old.get(name) && values.get(name) != null })),
			output: output.slice(before, next.output),
		};
	});
	return { names, rows, writes: output !== '' };
}

/** @param {string} source @param {keyof typeof LANGUAGES} language @param {'es' | 'en'} lang @param {string} [input] */
export function drawTrace(source, language, lang, input = '') {
	const words = WORDS[lang];
	const { names, rows, writes } = traceRows(source, language, input);
	const lines = highlightLines(source.trimEnd(), LANGUAGES[language]);
	const head = [words.line, words.code, ...names.map((name) => `<code>${name}</code>`), ...(writes ? [words.output] : [])];
	const body = rows.map(({ line, result, values, output }) => {
		const answer = result === undefined ? '' : ` <span class="seguimiento-resultado">${result ? words.yes : words.no}</span>`;
		const cells = values.map(({ value, changed }) => `<td${changed ? ' class="seguimiento-cambia"' : ''}>${value === undefined ? '' : value === null ? `<span class="seguimiento-vacio" aria-label="${words.none}">?</span>` : `<code>${escape(value)}</code>`}</td>`);
		const screen = writes ? [`<td>${output ? `<code>${escape(output.replace(/\n/g, '↵').replace(/\t/g, '⇥'))}</code>` : ''}</td>`] : [];
		return `<tr><th scope="row">${line}</th><td class="seguimiento-codigo"><code>${lines[line - 1].trimStart()}</code>${answer}</td>${[...cells, ...screen].join('')}</tr>`;
	});
	return `<div class="seguimiento codigo not-content" role="group" tabindex="0" aria-label="${words.table}"><table><thead><tr>${head.map((text) => `<th scope="col">${text}</th>`).join('')}</tr></thead><tbody>${body.join('')}</tbody></table></div>`;
}
