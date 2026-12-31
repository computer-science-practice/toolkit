import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assemble, checkCode, checkGaps, signed, valueOf, X86, X86Error } from '../../src/digital/x86.js';

const run = (/** @type {string} */ source, options = {}) => {
	const cpu = new X86(assemble(source), { loose: true, ...options });
	assert.equal(cpu.run(), true);
	return cpu;
};
const code = (/** @type {string} */ source) => {
	try {
		run(source);
	} catch (error) {
		assert.ok(error instanceof X86Error);
		return `${error.line} ${error.code}`;
	}
	return '';
};
const SUM = `suma:	xor eax, eax
.otro:	test rsi, rsi
	jz .fin
	add rax, [rdi]
	add rdi, 8
	dec rsi
	jmp .otro
.fin:	ret`;

test('registros: escribir en 32 bits borra la mitad alta; en 16 u 8, no', () => {
	assert.equal(run('mov rax, -1\nmov eax, 5').registers.rax, 5n);
	assert.equal(run('mov rax, -1\nmov ax, 5').registers.rax, 0xffffffffffff0005n);
	assert.equal(run('mov rax, -1\nmov ah, 0').registers.rax, 0xffffffffffff00ffn);
});

test('saltos con y sin signo, bucles y condiciones', () => {
	assert.equal(run('mov rax, -1\ncmp rax, 1\nsetl bl\nseta cl').registers.rbx, 1n);
	assert.equal(run('mov ecx, 5\nxor eax, eax\nx: add rax, rcx\nloop x').registers.rax, 15n);
	assert.equal(run('mov eax, 3\ncmp eax, 3\njne n\nmov ebx, 7\nn: nop').registers.rbx, 7n);
});

test('pila y subrutinas', () => {
	const cpu = run('_start: mov edi, 5\ncall fact\nmov edi, eax\nmov eax, 60\nsyscall\nfact: cmp edi, 1\njg .r\nmov eax, 1\nret\n.r: push rdi\ndec edi\ncall fact\npop rdi\nimul eax, edi\nret');
	assert.deepEqual([cpu.exit, cpu.registers.rsp], [120, 0x7ffffffff000n - 0x100n]);
	assert.equal(run('push rbp\nmov rbp, rsp\nsub rsp, 16\nmov qword [rbp - 8], 9\nmov rax, [rbp - 8]\nleave').registers.rax, 9n);
});

test('datos, direcciones y texto', () => {
	const cpu = run("section .data\nv: dd 1, -2, 3\nn equ ($ - v) / 4\n" + 't: db "hola", 10\nlargo equ $ - t\nsection .text\n_start: movsxd rbx, dword [v + 4]\nmov eax, 1\nmov edi, 1\nmov rsi, t\nmov edx, largo\nsyscall\nmov r8, n\nmov eax, 60\nxor edi, edi\nsyscall');
	assert.deepEqual([signed(cpu.registers.rbx), cpu.output, cpu.registers.r8], [-2n, 'hola\n', 3n]);
	const read = run('section .bss\nb: resb 8\nsection .text\n_start: xor eax, eax\nxor edi, edi\nmov rsi, b\nmov edx, 8\nsyscall\nmov rbx, rax\nmov eax, 60\nsyscall', { input: 'ab\ncd' });
	assert.equal(valueOf(read, 'bl'), 3n);
});

test('errores, con su línea', () => {
	assert.equal(code('mov rax, 1\nmovv rax, 2'), '2 instruction');
	assert.equal(code('mov [rax], 5'), '1 size');
	assert.equal(code('section .data\na: dq 1\nsection .text\nmov [a], [a]'), '4 two-memory');
	assert.equal(code('mov rax, ebx'), '1 sizes');
	assert.equal(code('mov rax, [0]'), '1 segfault');
	assert.equal(code('xor ecx, ecx\ndiv ecx'), '2 divide-zero');
	assert.equal(code('jmp nada'), '1 unknown');
});

test('corregir una subrutina: resultado, registros que se conservan y pila', () => {
	const cases = [{ args: [{ dq: [3, -4, 9] }, 3], espera: { devuelve: 8 } }, { args: [{ dq: [] }, 0], espera: { devuelve: 0 } }];
	const check = (/** @type {string} */ s, more = {}) => checkCode(s, cases, { name: 'suma', ...more });
	assert.equal(check(SUM).correct, true);
	assert.deepEqual(check(SUM.replace('xor eax, eax', 'nop')).reason, 'result');
	assert.deepEqual(check(SUM.replace('xor eax, eax', 'mov rbx, 0\nxor eax, eax')), { correct: false, score: 0, reason: 'preserved', case: 0, name: 'rbx' });
	assert.equal(check(SUM.replace('xor eax, eax', 'xor eax, eax\npush rax')).reason, 'error.no-code');
	assert.equal(check(SUM.replace('jz .fin', 'nop\nnop')).reason, 'error.segfault');
	assert.equal(check(SUM.replace('dec rsi', 'nop')).reason, 'error.segfault');
	assert.equal(check(SUM, { max: 5 }).reason, 'long');
	assert.equal(check(SUM, { without: ['jmp'] }).reason, 'without');
	assert.equal(checkCode('f: mov dword [rdi + 4], 0\nret', [{ args: [{ dd: [1] }], espera: {} }], { name: 'f' }).reason, 'outside');
	assert.throws(() => check('otra: ret'), X86Error);
	const swap = 'cambia: mov eax, [rdi]\nmov ecx, [rsi]\nmov [rdi], ecx\nmov [rsi], eax\nret';
	assert.equal(checkCode(swap, [{ args: [{ dd: [1] }, { dd: [-2] }], espera: { args: { 0: { dd: [-2] }, 1: { dd: [1] } } } }], { name: 'cambia' }).correct, true);
});

test('un entero de 32 bits llega sin extender el signo', () => {
	const cases = [{ args: [{ int: -3 }], espera: { devuelve: -3 } }];
	assert.equal(checkCode('f: mov rax, rdi\nret', cases, { name: 'f' }).correct, false);
	assert.equal(checkCode('f: movsxd rax, edi\nret', cases, { name: 'f' }).correct, true);
});

test('líneas sueltas y huecos', () => {
	const cases = [{ registros: { rbx: 7 }, espera: { registros: { rax: 21 } } }];
	assert.equal(checkCode('lea rax, [rbx + rbx*2]', cases).correct, true);
	const gaps = 'mov rax, <<rbx>>\nimul rax, <<3|0x3>>';
	assert.deepEqual(checkGaps(gaps, ['RBX', '0x03'], cases), [true, true]);
	assert.deepEqual(checkGaps(gaps, ['rbx', '4'], cases), [true, false]);
	assert.deepEqual(checkGaps('mov rax, [rbx + <<rcx*8>>]', ['rcx * 8']), [true]);
	assert.deepEqual(checkGaps('mov <<rax>>, rbx\nimul rax, 3', ['rax'], cases), [true]);
	assert.deepEqual(checkGaps('mov rax, rbx\n<<imul rax, 3>>', ['lea rax, [rax + rax*2]'], cases), [true]);
});

test('times admite una cuenta con constantes', () => {
	assert.equal(run('a equ 3\nb equ 4\nsection .data\nv: times a * b db 7\nn: times (a + 1) dw 1, 2\nf equ $ - v\nsection .text\nmov eax, f').registers.rax, 28n);
	assert.equal(code('section .data\nv: times x db 7\nsection .text\nnop'), '2 unknown');
});

test('un negativo escrito en hexadecimal con 64 bits', () => {
	assert.equal(run('mov rax, 100\nand rax, 0xFFFFFFFFFFFFFFF0').registers.rax, 96n);
	assert.equal(code('add rax, 0x80000000'), '1 range');
	assert.equal(code('add rax, 0xFFFFFFFF00000000'), '1 range');
});
