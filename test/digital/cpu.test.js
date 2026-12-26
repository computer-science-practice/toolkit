import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assemble, checkProgram, Cpu, disassemble, hex, signed } from '../../src/digital/cpu.js';

const SUM = `
	SET R0, 0        ; suma
	SET R1, temps    ; por dónde vamos
	LOAD R2, cuantas
bucle:	LOAD R3, [R1]
	ADD R0, R3
	SET R3, 1
	ADD R1, R3
	SUB R2, R3
	JZ fin
	JMP bucle
fin:	STORE R0, suma
	HALT
cuantas: DATA 4
suma:   DATA 0
temps:  DATA 18, 21, -3, 0x10
`;

test('ensamblar: cada instrucción, en su palabra', () => {
	const { words, labels, data } = assemble('LOAD R2, 0x2A\nSTORE R1, 5\nSET R3, -2\nADD R1, R2\nNOT R2\nLOAD R0, [R3]\nSTORE R0, [R3]\nJN x\nx: HALT\nDATA -1');
	assert.deepEqual(words.map((w) => hex(w)), ['182A', '2405', '3CFE', '5600', '9800', 'B300', 'C300', 'F008', '0000', 'FFFF']);
	assert.deepEqual([labels, data], [{ x: 8 }, [9]]);
	assert.deepEqual(words.slice(0, 8).map(disassemble), ['LOAD R2, 0x2A', 'STORE R1, 0x05', 'SET R3, -2', 'ADD R1, R2', 'NOT R2', 'LOAD R0, [R3]', 'STORE R0, [R3]', 'JN 0x08']);
	for (const w of words.slice(0, 8)) assert.equal(assemble(disassemble(w)).words[0], w);
});

test('ejecutar un programa con un bucle', () => {
	const { words, labels } = assemble(SUM);
	const cpu = new Cpu(words);
	assert.equal(cpu.run(), true);
	assert.equal(signed(cpu.memory[labels.suma]), 52);
	assert.equal(cpu.cycles % 3, 0);
});

test('indicadores, desbordamiento y desplazamiento', () => {
	const run = (/** @type {string} */ s) => { const c = new Cpu(assemble(s).words); c.run(); return c; };
	let c = run('LOAD R0, m\nSET R1, 1\nADD R0, R1\nHALT\nm: DATA 32767');
	assert.deepEqual([signed(c.registers[0]), c.n, c.z], [-32768, 1, 0]);
	c = run('SET R0, 5\nSUB R0, R0\nSET R0, 9\nHALT');
	assert.deepEqual([c.registers[0], c.z, c.n], [9, 1, 0]);
	c = run('SET R0, -5\nSHR R0\nHALT');
	assert.equal(signed(c.registers[0]), -3);
	assert.equal(new Cpu(assemble('x: JMP x').words).run(100), false);
});

test('ciclo a ciclo', () => {
	const c = new Cpu(assemble('SET R1, 7\nHALT').words);
	c.cycle();
	assert.deepEqual([c.ir, c.pc, c.registers[1], c.phase], [0x3407, 1, 0, 1]);
	c.cycle();
	c.cycle();
	assert.deepEqual([c.registers[1], c.phase, c.changed], [7, 0, ['r1']]);
	c.step();
	assert.equal(c.halted, true);
	assert.equal(c.cycles, 6);
});

test('errores del ensamblador, con su línea', () => {
	for (const [s, code, line] of [['MOVE R1, R2', 'instruction', 1], ['\nADD R1', 'arguments', 2], ['ADD R1, R4', 'register', 1], ['JMP nada', 'unknown', 1], ['SET R0, 200', 'range', 1], ['a: HALT\na: HALT', 'repeated', 2], ['add: HALT', 'label', 1], ['LOAD R0, ', 'arguments', 1], ['JMP [R1]', 'number', 1], ['MOV R1, 5', 'register', 1], ['DATA', 'arguments', 1], ['SET R1, R2', 'number', 1]]) {
		assert.throws(() => assemble(/** @type {string} */ (s)), (e) => e.code === code && e.line === line, String(s));
	}
});

test('corregir un programa con varios casos', () => {
	const cases = [{ espera: { suma: 52 } }, { datos: { cuantas: 1, temps: [7] }, espera: { suma: 7 } }];
	assert.deepEqual(checkProgram(SUM, cases), { correct: true, score: 1 });
	assert.equal(checkProgram(SUM, cases, { max: 5 }).reason, 'long');
	const bad = checkProgram(SUM.replace('ADD R0, R3', 'MOV R0, R3'), cases);
	assert.deepEqual([bad.reason, bad.case, bad.name, bad.got, bad.wanted, bad.score], ['result', 0, 'suma', [16], [52], 0.25]);
	assert.equal(checkProgram('x: JMP x\nsuma: DATA 0', [{ espera: { suma: 1 } }], { limit: 50 }).reason, 'endless');
	assert.throws(() => checkProgram('HALT', [{ espera: { suma: 1 } }]), (e) => e.code === 'missing');
});
