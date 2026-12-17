// @ts-check
// El intérprete da lo mismo que un compilador de C: en los programas de ejemplo y en miles de expresiones
// al azar (siempre las mismas). Sin compilador en el sistema, estas pruebas se saltan.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, execute } from '../../src/programming/language/index.js';
import { compile, compiler, output, testPrograms } from '../../src/programming/testing.js';

const skip = compiler ? false : 'no hay compilador de C';

testPrograms(new URL('./programs', import.meta.url));

/** Números al azar con semilla. @param {number} seed */
function random(seed) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

test('expresiones al azar: igual que el compilador', { skip }, () => {
	const next = random(2026);
	const pick = (/** @type {any[]} */ list) => list[Math.floor(next() * list.length)];
	/** @param {number} depth @returns {string} */
	const expression = (depth) => {
		if (depth === 0 || next() < 0.15) return pick(['a', 'b', 'c', 'x', 'y', 'f', 'k', '3', '10', '0', '2.5', '0.1', '1.5f', "'A'", '7', '1', 'true']);
		const kind = next();
		if (kind < 0.1) return `(${pick(['int', 'float', 'double', 'bool'])}) (${expression(depth - 1)})`;
		if (kind < 0.18) return `!${pick(['a', 'x', '(a > b)'])}`;
		if (kind < 0.26) return `-(${expression(depth - 1)})`;
		const op = pick(['+', '-', '*', '/', '+', '-', '*', '/', '%', '<', '<=', '>', '>=', '==', '!=', '&&', '||']);
		const side = () => (next() < 0.5 ? `(${expression(depth - 1)})` : expression(depth - 1));
		return `${side()} ${op} ${side()}`;
	};
	const head = '#include <stdio.h>\n#include <stdbool.h>\nint main() {\nint a = 17, b = -5, c = 1000; double x = 3.25, y = -0.7; float f = 0.3f; char k = \'c\';\n';
	const tail = '\nreturn a + b + c + x + y + f + k > 0;\n}\n';

	/** @type {string[]} */
	const good = [];
	for (let tried = 0; good.length < 4000 && tried < 40000; tried++) {
		const text = expression(4);
		// Solo las que C define: las que dan error aquí (dividir por cero, pasarse de rango, resto de un real) no se comparan.
		const line = `printf("%.12f\\n", (double) (${text}));`;
		// Tampoco las comparaciones encadenadas, de las que aquí se avisa: hay compiladores que ya no las admiten.
		const { program, warnings } = analyze(head + line + tail, 'c');
		if (warnings.some(({ code }) => code === 'chained')) continue;
		if (program && !execute(program).error) good.push(line);
	}
	assert.equal(good.length, 4000);
	const source = head + good.join('\n') + tail;
	const ours = output(source, 'c').split('\n');
	const theirs = compile(source)('').split('\n');
	good.forEach((line, index) => assert.equal(ours[index], theirs[index], line));
});

test('números al azar: printf redondea igual que el compilador', { skip }, () => {
	const next = random(7);
	const lines = Array.from({ length: 2000 }, () => {
		const value = next() < 0.3 ? (Math.floor(next() * 4000) - 2000) / 8 : (next() - 0.5) * 10 ** Math.floor(next() * 18 - 4);
		const format = `%${next() < 0.3 ? '0' : next() < 0.3 ? '-' : ''}${Math.floor(next() * 14) || ''}.${Math.floor(next() * 9)}f`;
		return `printf("[${format}]\\n", ${Number.isInteger(value) ? `${value}.0` : value});`;
	});
	const source = `#include <stdio.h>\nint main() {\n${lines.join('\n')}\nreturn 0;\n}\n`;
	assert.equal(output(source, 'c'), compile(source)(''));
});
