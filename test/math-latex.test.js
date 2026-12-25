import assert from 'node:assert/strict';
import { test } from 'node:test';
import katex from 'katex';
import { parse } from '../src/calculator/engine.js';
import { matrixLatex, previewLatex, toLatex } from '../src/math/latex.js';

const tex = (text, variables = ['x', 'y']) => toLatex(parse(text, { variables, memory: false, autoClose: false }));

test('vista previa: lo leído, en LaTeX', () => {
	assert.equal(tex('3/4'), '\\dfrac{3}{4}');
	assert.equal(tex('2,5 + 0.5'), '2{,}5 + 0{,}5');
	assert.equal(tex('2x^2 - 3x'), '2\\,x^{2} - 3\\,x');
	assert.equal(tex('2·3'), '2 \\cdot 3');
	assert.equal(tex('2(3/4)'), '2 \\cdot \\dfrac{3}{4}', 'no parece un número mixto');
	assert.equal(tex('(x+1)^2'), '\\left(x + 1\\right)^{2}');
	assert.equal(tex('-2^2'), '-2^{2}');
	assert.equal(tex('(-2)^2'), '\\left(-2\\right)^{2}');
	assert.equal(tex('x - (y + 1)'), 'x - \\left(y + 1\\right)');
	assert.equal(tex('x - (y - 1)'), 'x - \\left(y - 1\\right)');
	assert.equal(tex('x + (y + 1)'), 'x + y + 1');
	assert.equal(tex('x + -1'), 'x + \\left(-1\\right)');
	assert.equal(tex('(3/4)^2'), '\\left(\\dfrac{3}{4}\\right)^{2}');
	assert.equal(tex('raiz(2)'), '\\sqrt{2}');
	assert.equal(tex('raiz(8; 3)'), '\\sqrt[3]{8}');
	assert.equal(tex('√2x'), '\\sqrt{2}\\,x');
	assert.equal(tex('sen(x)^2'), '\\operatorname{sen}\\left(x\\right)^{2}');
	assert.equal(tex('log(8; 2)'), '\\log_{2}\\left(8\\right)');
	assert.equal(tex('pi/2'), '\\dfrac{\\pi}{2}');
	assert.equal(tex('3,2E5'), '3{,}2 \\cdot 10^{5}');
	assert.equal(tex('abs(x)'), '\\left|x\\right|');
	assert.equal(tex('x²'), 'x^{2}');
	assert.equal(previewLatex('ln|x|', 'valor', ['x']), previewLatex('ln(abs(x))', 'valor', ['x']));
});

test('vista previa de una matriz', () => {
	assert.equal(previewLatex('1, 2; 3/4, x', 'matriz', ['x']), '\\begin{pmatrix} 1 & 2 \\\\ \\dfrac{3}{4} & x \\end{pmatrix}');
	assert.doesNotThrow(() => katex.renderToString(previewLatex('(1, 0; 0, 1)', 'matriz'), { throwOnError: true }));
	assert.equal(matrixLatex([['1', ''], ['', 'x']], ['x']), '\\begin{pmatrix} 1 & \\square \\\\ \\square & x \\end{pmatrix}', 'casillas vacías');
	assert.doesNotThrow(() => katex.renderToString(matrixLatex([['1', ''], ['', '2']]), { throwOnError: true }));
});

test('todo lo que sale se puede dibujar con KaTeX', () => {
	const samples = ['3/4 + raiz(2)x^2', 'tg(x)/cos(x)', 'exp(-x^2)', '5!', '50%', 'arcsen(1/2)', 'ln(abs(x))', '(2/3)^-1', '2^3^2', 'mcd(12; 18)'];
	for (const sample of samples) assert.doesNotThrow(() => katex.renderToString(tex(sample), { throwOnError: true }), sample);
});

test('vista previa de un límite', () => {
	assert.equal(previewLatex('inf', 'limite'), '+\\infty');
	assert.equal(previewLatex('- inf', 'limite'), '-\\infty');
	assert.equal(previewLatex('3/4', 'limite'), '\\dfrac{3}{4}');
	assert.doesNotThrow(() => katex.renderToString(previewLatex('no existe', 'limite'), { throwOnError: true }));
});
