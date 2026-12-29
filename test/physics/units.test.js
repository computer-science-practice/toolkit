import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkQuantity, parseQuantity, parseUnit } from '../../src/physics/units.js';

const value = (/** @type {string} */ text) => {
	const q = parseQuantity(text);
	assert.ok(!('error' in q), `${text}: ${JSON.stringify(q)}`);
	return Number(q.value.toPrecision(10));
};
const check = (/** @type {string} */ text, /** @type {string} */ answer, more = {}) => checkQuantity(text, { answer, ...more });

test('muchas formas de escribir la misma cantidad', () => {
	for (const text of ['3,2 mA', '3.2mA', '0,0032 A', '3,2·10^-3 A', '3,2*10^-3 A', '3,2x10^-3 A', '3,2 × 10⁻³ A', '3.2e-3 A', '3,2E-3A', '32·10^-4 A', '3200 µA', '3200 uA', '3200 μA', '+3,2 mA', '3,2·10^(-3) A', '3,2 mC/s', '16/5 mA'])
		assert.equal(check(text, '3,2 mA').correct, true, text);
	assert.equal(value('12 000 V'), 12000);
	assert.equal(value('−4 V'), -4);
	assert.equal(value('2π·10^-3 s'), Number((2e-3 * Math.PI).toPrecision(10)));
	assert.equal(value('10√2 V'), Number((10 * Math.SQRT2).toPrecision(10)));
	assert.equal(value('100π rad/s'), Number((100 * Math.PI).toPrecision(10)));
	assert.equal(value('1/2 m'), 0.5);
	assert.equal(value('5 1/s'), 5);
	assert.equal(value('4,7 kΩ'), 4700);
	assert.equal(value('4,7 kohm'), 4700);
	assert.equal(value('4,7 KΩ'), 4700);
	assert.equal(value('10^5 V/m'), 1e5);
	assert.equal(value(',5 V'), 0.5);
	assert.equal(value('2 mAh'), 7.2);
	assert.equal(value('2 kWh'), 7.2e6);
	assert.equal(value('3 min'), 180);
	assert.equal(value('3 mm'), 0.003);
	assert.equal(value('2 mT'), 0.002);
	assert.equal(value('7 T'), 7);
	assert.equal(value('20 Mbit/s'), 2e7);
	assert.equal(value('20 Mbps'), 2e7);
});

test('unidades compuestas equivalentes', () => {
	for (const [text, answer] of [['5 V/m', '5 N/C'], ['5 N·m²/C²', '5 N m^2 / C^2'], ['5 Wb', '5 T·m2'], ['5 J/C', '5 V'], ['5 C/V', '5 F'], ['5 kg·m/s2', '5 N'], ['5 kg m s^-2', '5 N'], ['5 N/(A·m)', '5 T'], ['5 Ω·s', '5 H'], ['5 J/s', '5 W'], ['5 1/s', '5 Hz'], ['5 s^-1', '5 Hz'], ['5 A·s', '5 C'], ['5 V·m', '5 N·m²/C'], ['5 μC/m²', '5·10^-6 C/m^2'], ['5 J', '5 N·m']])
		assert.deepEqual(check(text, answer), { correct: true }, `${text} = ${answer}`);
	assert.equal(parseUnit('m/s^2')?.dim.join(), '1,0,-2,0,0,0,0');
	for (const bad of ['', 'foo', 'm/(s', 'mV^', '/', 'a', 'v']) assert.equal(parseUnit(bad), null, bad);
});

test('qué falla', () => {
	const why = (/** @type {string} */ text, answer = '3,2 mA', more = {}) => check(text, answer, more).reason;
	assert.equal(why('3,2'), 'missing');
	assert.equal(why('3,2 mV'), 'dimension');
	assert.equal(why('-3,2 mA'), 'sign');
	assert.equal(why('3,2 A'), 'prefix');
	assert.equal(why('3,2 µA'), 'prefix');
	assert.equal(why('3,3 mA'), 'close');
	assert.equal(why('7 mA'), undefined);
	assert.equal(why('hola'), 'number');
	assert.equal(why('3,2 ma'), 'unit-unknown');
	assert.equal(why('1,5 V', '1,5'), 'extra');
	assert.equal(why('30', '30°'), 'missing');
	assert.equal(why('50 rad/s', '50 Hz'), 'dimension');
	assert.equal(why('50 W', '50 VA'), 'dimension');
	assert.equal(why('0,5 A', '500 mA', { asked: 'mA' }), 'asked');
	assert.equal(why('3,19 mA'), undefined);
	assert.equal(check('3,19 mA', '3,2 mA').correct, true);
	assert.equal(check('30°', '30°').correct, true);
	assert.equal(check('30 grados', '30°').correct, true);
	assert.equal(check('0,5236 rad', '30°').correct, true);
	assert.equal(check('0', '0 V').correct, true);
	assert.equal(check('50 %', '0,5').correct, true);
	assert.equal(check('1,33', '1,33').correct, true);
	assert.throws(() => check('1 V', '1 voltio'), /no se entiende/);
});

test('una unidad se puede escribir con superíndices', () => {
	assert.deepEqual(parseUnit('m²'), parseUnit('m^2'));
	assert.deepEqual(parseUnit('N·m²/C²'), parseUnit('N·m^2/C^2'));
	assert.deepEqual(parseUnit('s⁻¹'), parseUnit('s^-1'));
});
