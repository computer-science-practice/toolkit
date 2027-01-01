import assert from 'node:assert/strict';
import { test } from 'node:test';
import draw from '../src/writing/figure.js';
import { correctionPrompt, fillPrompt, TEXT_SLOT } from '../src/writing/prompt.js';
import { countWords, plain, textHtml } from '../src/writing/text.js';

const ejercicio = {
	enunciado: { es: 'Escribe un **correo** a Irene.', en: 'Write an **email** to Irene.' },
	partida: 'Notas: *lunes* a las 9.',
	extension: { min: 40, max: 60 },
	criterios: [{ es: 'El [[asunto|asunto]] dice de qué va.', en: 'The subject line says what it is about.' }, { es: 'Hay saludo.', en: 'There is a greeting.' }, { es: 'Se trata de usted.', en: 'It uses usted.' }],
};

test('cuenta palabras, no signos sueltos', () => {
	assert.equal(countWords(''), 0);
	assert.equal(countWords('  Hola,  Irene:\n\nson las 9.30 — creo '), 6);
});

test('quita las marcas', () => {
	assert.equal(plain('**a** *b* `c` [[id|d]] [[e]] 2 * 3 * 4'), 'a b c d e 2 * 3 * 4');
});

test('el texto a copiar lleva todo, en cada idioma', () => {
	const es = correctionPrompt(ejercicio, 'es');
	for (const trozo of ['Escribe un correo a Irene.', 'Notas: lunes a las 9.', 'Entre 40 y 60 palabras.', '1. El asunto dice de qué va.', '3. Se trata de usted.', TEXT_SLOT]) assert.ok(es.includes(trozo), trozo);
	const en = correctionPrompt({ ...ejercicio, partida: undefined }, 'en');
	assert.match(en, /reply in English/);
	assert.match(en, /writing in Spanish/);
	assert.ok(!en.includes('SOURCE TEXT'));
	assert.ok(en.includes('Between 40 and 60 words.'));
});

test('el texto entra tal cual, aunque lleve signos especiales', () => {
	assert.ok(fillPrompt(correctionPrompt(ejercicio, 'es'), ' Cuesta $& y $1. ').includes('\nCuesta $& y $1.\n'));
});

test('el recuadro: párrafos, saltos, idioma y título', () => {
	assert.equal(textHtml('Hola, <b>:\nuno\n\n**dos** *tres*', { title: 'Correo' }), '<figure class="csp-text not-content"><figcaption>Correo</figcaption><blockquote lang="es"><p>Hola, &lt;b&gt;:<br>uno</p><p><strong>dos</strong> <em>tres</em></p></blockquote></figure>');
	assert.match(draw({ texto: 'a', titulo: { es: 'Acta', en: 'Minutes' } }, { lang: 'en', where: 'x' }), /Minutes/);
	assert.throws(() => draw({}, { lang: 'es', where: 'x.yaml' }), /x\.yaml/);
});

test('la figura del enunciado va descrita con palabras, detrás del encargo', () => {
	const exercise = { enunciado: { es: 'Mejora la pantalla', en: 'x' }, extension: { min: 10, max: 20 }, criterios: [{ es: 'uno', en: 'one' }] };
	const prompt = correctionPrompt(exercise, 'es', 'Pantalla de móvil: botón "OK".');
	assert.match(prompt, /ENCARGO\nMejora la pantalla\n\nLO QUE SE VE EN EL DIBUJO\nPantalla de móvil: botón "OK"\./);
	assert.doesNotMatch(correctionPrompt(exercise, 'es'), /DIBUJO/);
});
