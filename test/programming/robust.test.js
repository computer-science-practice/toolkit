// @ts-check
// Programas rotos al azar (siempre los mismos): el intérprete responde siempre con un error de los suyos o
// los ejecuta; nunca falla él.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, execute } from '../../src/programming/language/index.js';
import { programsIn, versions } from '../../src/programming/testing.js';

test('un programa roto da un error en una línea del programa, nunca un fallo del intérprete', () => {
	let seed = 12345;
	const next = (/** @type {number} */ limit) => (seed = (seed * 48271) % 2147483647) % limit;
	const sources = programsIn(new URL('./programs', import.meta.url)).flatMap((program) => versions(program).map(([source, language]) => /** @type {const} */ ([source, language, program.inputs[0]])));
	let ran = 0;
	for (let i = 0; i < 12000; i++) {
		const [source, language, input] = sources[i % sources.length];
		const pieces = source.match(/\w+|\s+|[^\w\s]/g) ?? [];
		for (let change = next(3); change >= 0; change--) {
			const at = next(pieces.length);
			const kind = next(3);
			if (kind === 0) pieces.splice(at, 1);
			else if (kind === 1) pieces[at] = pieces[next(pieces.length)];
			else pieces.splice(at, 0, pieces[next(pieces.length)]);
		}
		const broken = pieces.join('');
		const { program, errors, warnings } = analyze(broken, language);
		const { length } = broken.split('\n');
		const result = program ? execute(program, { input, maxSteps: 2000, record: 20 }) : null;
		if (result) ran++;
		for (const error of [...errors, ...warnings, ...(result?.error ? [result.error] : [])]) {
			assert.ok(error.line >= 1 && error.line <= length && error.column >= 1, `${error.message}\n${broken}`);
		}
		assert.ok(program || errors.length > 0);
	}
	assert.ok(ran > 500);
});
