import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainMathText, renderMath, renderMathText, splitMath } from '../src/math/index.js';

test('parte el texto en trozos de texto y fórmulas', () => {
	assert.deepEqual(splitMath('Si $a<b$, entonces $b>a$.'), [
		{ type: 'text', value: 'Si ' },
		{ type: 'math', value: 'a<b' },
		{ type: 'text', value: ', entonces ' },
		{ type: 'math', value: 'b>a' },
		{ type: 'text', value: '.' },
	]);
});

test('un dólar escapado es un dólar normal', () => {
	assert.deepEqual(splitMath('Cuesta 5 \\$ y $x$'), [
		{ type: 'text', value: 'Cuesta 5 $ y ' },
		{ type: 'math', value: 'x' },
	]);
});

test('los dólares del código en línea no son fórmulas', () => {
	assert.deepEqual(splitMath('`mean(viajes$x)` da $\\bar{x}$; con `a$b` y `c$d`, no'), [
		{ type: 'text', value: '`mean(viajes$x)` da ' },
		{ type: 'math', value: '\\bar{x}' },
		{ type: 'text', value: '; con `a$b` y `c$d`, no' },
	]);
	assert.deepEqual(splitMath('`a\\$b`'), [{ type: 'text', value: '`a$b`' }]);
});

test('sin fórmulas, el texto queda igual (escapado)', () => {
	assert.equal(renderMathText('p → q y a < b'), 'p → q y a &lt; b');
});

test('las fórmulas pasan por KaTeX, con MathML', () => {
	const html = renderMathText('Raíz: $\\sqrt{2}$');
	assert.match(html, /^Raíz: <span class="katex">/);
	assert.match(html, /<math/);
});

test('el formato solo se aplica al texto, no a las fórmulas', () => {
	const html = renderMathText('*a* $a*b$', { format: (text) => text.replaceAll('*', '!') });
	assert.match(html, /^!a! <span class="katex">/);
	assert.doesNotMatch(html.slice(4), /!/);
});

test('las fórmulas en bloque llevan katex-display', () => {
	assert.match(renderMath('\\int_0^1 x\\,dx', { display: true }), /katex-display/);
});

test('una fórmula mal escrita falla diciendo dónde está', () => {
	assert.throws(() => renderMath('\\frac{1}{', { where: 'conceptos/x.yaml' }), /Fórmula no válida en conceptos\/x\.yaml: \$\\frac\{1\}\{\$/);
});

test('sin HTML, la fórmula queda en LaTeX sin dólares', () => {
	assert.equal(plainMathText('Es $a^2$ \\$'), 'Es a^2 $');
});
