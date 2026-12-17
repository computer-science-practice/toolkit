// @ts-check
// Comprobación de un programa ya leído, antes de ejecutarlo: variables declaradas, tipos y llamadas.
// Completa el árbol: pone el tipo a cada expresión, une cada nombre con su variable y añade las
// conversiones que C hace solas. Sigue después de un error, para dar todos a la vez.
//
// El pseudocódigo no mezcla tipos: para operar un entero con un real hay que convertirlo. C sí mezcla, y
// de lo que suele ser un fallo se avisa (`warnings`).

import { closest, ProgramError } from './errors.js';
import { parseFormat } from './format.js';
import { LIBRARY } from './library.js';
import { encode } from './memory.js';
import { arrayC, bytes, C, findField, isPointer, isReal, isText, PSEUDO, pointerC, sameType, UNKNOWN, VOID } from './types.js';
import { written } from './written.js';

/** @typedef {import('./ast.js').Expression} Expression */
/** @typedef {import('./ast.js').Statement} Statement */
/** @typedef {import('./ast.js').Variable} Variable */
/** @typedef {import('./ast.js').Program} Program */
/** @typedef {import('./ast.js').Function} Function */
/** @typedef {import('./types.js').Type} Type */
/** @typedef {import('./errors.js').Position} Position */

/** Las funciones y acciones del pseudocódigo: lo que reciben y lo que devuelven. @type {Record<string, { takes: Type[]; gives: Type | null }>} */
const BUILTIN = {
	readInteger: { takes: [], gives: PSEUDO.integer },
	readReal: { takes: [], gives: PSEUDO.real },
	readChar: { takes: [], gives: PSEUDO.char },
	readString: { takes: [], gives: PSEUDO.string },
	readBoolean: { takes: [], gives: PSEUDO.boolean },
	writeInteger: { takes: [PSEUDO.integer], gives: null },
	writeReal: { takes: [PSEUDO.real], gives: null },
	writeChar: { takes: [PSEUDO.char], gives: null },
	writeString: { takes: [PSEUDO.string], gives: null },
	writeBoolean: { takes: [PSEUDO.boolean], gives: null },
	integerToReal: { takes: [PSEUDO.integer], gives: PSEUDO.real },
	realToInteger: { takes: [PSEUDO.real], gives: PSEUDO.integer },
	charToCode: { takes: [PSEUDO.char], gives: PSEUDO.integer },
	codeToChar: { takes: [PSEUDO.integer], gives: PSEUDO.char },
	length: { takes: [PSEUDO.string], gives: PSEUDO.integer },
	concat: { takes: [PSEUDO.string, PSEUDO.string], gives: PSEUDO.string },
	charToString: { takes: [PSEUDO.char], gives: PSEUDO.string },
	assert: { takes: [PSEUDO.boolean], gives: null },
	free: { takes: [{ kind: 'pointer', name: 'pointer', to: VOID }], gives: null },
};

/** Las del pseudocódigo que no reciben un valor, sino un sitio donde guardarlo o del que dar la dirección. */
const PLACES = ['alloc', 'address'];

/** @param {string} name */
const isBuiltin = (name) => Object.hasOwn(BUILTIN, name) || PLACES.includes(name);

/** Funciones de C que existen, pero no entran. */
const C_LIBRARY = new Set([
	'puts', 'putchar', 'gets', 'fputs', 'fprintf', 'sprintf', 'snprintf', 'sscanf', 'fscanf', 'fopen', 'fclose', 'fflush',
	'calloc', 'exit', 'rand', 'srand', 'atoi', 'atof', 'system', 'sqrt', 'pow', 'fabs', 'floor', 'ceil', 'round',
	'sin', 'cos', 'tan', 'exp', 'log', 'log10', 'fmod', 'strncpy', 'strncmp', 'strncat', 'strchr', 'strstr', 'memset', 'memcpy',
	'isalnum', 'ispunct', 'time',
]);

/**
 * Comprueba el programa y lo completa. Si es solo uno de los archivos de un programa, `elsewhere` son las funciones
 * de los demás y `globals`, cuántas constantes hay en los anteriores.
 * @param {Program} program @param {{ elsewhere?: Map<string, Function>; globals?: number }} [options]
 * @returns {{ errors: ProgramError[]; warnings: ProgramError[] }}
 */
export function check(program, options = {}) {
	const checker = new Checker(program, options);
	checker.run();
	return { errors: checker.errors, warnings: checker.warnings.sort((a, b) => a.line - b.line || a.column - b.column) };
}

class Checker {
	/** @param {Program} program @param {{ elsewhere?: Map<string, Function>; globals?: number }} options */
	constructor(program, { elsewhere = new Map(), globals = 0 }) {
		this.program = program;
		this.elsewhere = elsewhere;
		this.isC = program.language === 'c';
		/** @type {ProgramError[]} */
		this.errors = [];
		this.warnings = [...program.warnings];
		/** Los nombres visibles, del ámbito más interior al más exterior. @type {Map<string, Variable | { type: Type; value: number }>[]} */
		this.scopes = [new Map()];
		/** Nombres que ya han dado el error de no estar declarados. @type {Set<string>} */
		this.unknown = new Set();
		this.slots = globals;
		/** Las funciones del programa, por su nombre. @type {Map<string, { first: Function; made: Function | null }>} */
		this.functions = new Map();
		/** La que se está comprobando; `null`, el programa principal. @type {Function | null} */
		this.current = null;
		/** Dónde se está, para `break` y `continue`. @type {('loop' | 'switch')[]} */
		this.inside = [];
	}

	run() {
		const { program } = this;
		for (const type of program.enums) {
			for (const [value, name] of /** @type {string[]} */ (type.values).entries()) {
				if (this.scopes[0].has(name)) this.error('duplicate', program.body.position, { name });
				this.scopes[0].set(name, { type, value });
			}
		}
		for (const constant of program.constants) {
			this.statement(constant);
			if (constant.variable) constant.variable.global = true;
		}
		for (const made of program.functions) this.register(made);
		for (const made of program.functions) if (made.body) this.function(made);
		this.slots = 0;
		// En pseudocódigo, las variables no pueden llamarse como una constante.
		if (this.isC) this.statement(program.body);
		else this.scope(() => program.body.body.forEach((statement) => this.statement(statement)));
		program.slots = this.slots;
	}

	/** Apunta una función, para poder llamarla. @param {Function} made */
	register(made) {
		const { name, position, params, returns, body } = made;
		if (this.isC ? Object.hasOwn(LIBRARY, name) || name === 'printf' || name === 'scanf' : isBuiltin(name)) this.error('name-taken', position, { name });
		const known = this.functions.get(name);
		if (this.find(name) || (body && known?.made)) return this.error('duplicate', position, { name });
		if (returns.kind === 'array') this.error('return-vector', position, { name });
		if (!this.isC && params.length) params.forEach((param) => this.sized(param.type, param.position, param.name, true));
		if (body) this.program.compound = true;
		if (!known) {
			this.functions.set(name, { first: made, made: body ? made : null });
			return;
		}
		const { first } = known;
		if (!sameType(first.returns, returns) || first.params.length !== params.length || !first.params.every((param, index) => sameType(param.type, params[index].type))) {
			this.error('prototype-mismatch', position, { name, line: first.position.line });
		}
		if (body) known.made = made;
	}

	/** @param {Function} made */
	function(made) {
		const { name, params, returns, position } = made;
		const body = /** @type {import('./ast.js').Block} */ (made.body);
		this.current = made;
		this.slots = 0;
		this.scope(() => {
			for (const param of params) {
				if (!this.isC && isBuiltin(param.name)) this.error('name-taken', param.position, { name: param.name });
				if (this.scopes[0].has(param.name) || (!this.isC && this.find(param.name))) this.error('duplicate', param.position, { name: param.name });
				param.variable = { name: param.name, type: param.type, constant: param.constant, slot: this.slots++, position: param.position, ...(param.mode ? { mode: param.mode } : {}) };
				this.scopes[0].set(param.name, param.variable);
			}
			body.body.forEach((statement) => this.statement(statement));
		});
		if (returns.kind !== 'void') {
			if (!body.body.some(hasReturn)) this.error('return-missing', position, { name });
			else if (!returnsAlways(body.body)) this.warn('return-path', position, { name });
		}
		made.slots = this.slots;
		this.current = null;
	}

	/** Un vector tiene que decir cuántas posiciones tiene, salvo el que recibe una función. @param {Type} type @param {Position} position @param {string} name */
	sized(type, position, name, param = false) {
		for (let inner = /** @type {Type | undefined} */ (type), first = param; inner?.kind === 'array'; inner = inner.of, first = false) {
			if (inner.length === null && !first) return this.error('vector-empty', position, { name });
		}
	}

	/** @param {string} code @param {Position} position @param {Record<string, string | number>} [details] */
	error(code, position, details) {
		this.errors.push(new ProgramError(code, position, details));
	}

	/** @param {string} code @param {Position} position @param {Record<string, string | number>} [details] */
	warn(code, position, details) {
		this.warnings.push(new ProgramError(code, position, details));
	}

	/** @param {() => void} inside */
	scope(inside) {
		this.scopes.unshift(new Map());
		inside();
		this.scopes.shift();
	}

	/** @param {string} name */
	find(name) {
		for (const scope of this.scopes) {
			const found = scope.get(name);
			if (found) return found;
		}
		return null;
	}

	// ── Instrucciones ─────────────────────────────────────────────────────────────────────────────

	/** @param {Statement} statement */
	statement(statement) {
		switch (statement.kind) {
			case 'declare':
				return this.declare(statement);
			case 'expression':
				return this.expressionStatement(statement);
			case 'block':
				return this.scope(() => statement.body.forEach((inner) => this.statement(inner)));
			case 'empty':
				return;
			case 'if':
				statement.condition = this.condition(statement.condition);
				this.emptyBody(statement.then, 'if', statement.position);
				this.statement(statement.then);
				if (statement.otherwise) {
					this.emptyBody(statement.otherwise, 'else', statement.otherwise.position);
					this.statement(statement.otherwise);
				}
				return;
			case 'while':
				statement.condition = this.condition(statement.condition);
				this.emptyBody(statement.body, 'while', statement.position);
				return this.loopBody(statement.body);
			case 'do':
				this.loopBody(statement.body);
				statement.condition = this.condition(statement.condition);
				return;
			case 'count':
				return this.count(statement);
			case 'for':
				return this.scope(() => {
					statement.start.forEach((inner) => this.statement(inner));
					if (statement.condition) statement.condition = this.condition(statement.condition);
					if (statement.update) {
						statement.update = this.raw(statement.update);
						this.sequence(statement.update);
						this.useless(statement.update);
					}
					this.emptyBody(statement.body, 'for', statement.position);
					this.loopBody(statement.body);
				});
			case 'switch':
				return this.choice(statement);
			case 'break':
				if (this.inside.length === 0) this.error('break-alone', statement.position);
				return;
			case 'continue':
				if (!this.inside.includes('loop')) this.error('continue-alone', statement.position);
				return;
			case 'return':
				return this.return(statement);
		}
	}

	/** @param {import('./ast.js').Return} statement */
	return(statement) {
		const { position, value } = statement;
		const { current } = this;
		if (!this.isC && (!current || current.returns.kind === 'void')) {
			if (value) this.value(value);
			return this.error('return-outside', position);
		}
		if (!current) {
			if (!value) return this.error('return-empty', position);
			statement.value = this.assignable(this.value(value), C.int, position, 'main', 'return');
			return;
		}
		const { name, returns } = current;
		if (!value) return returns.kind === 'void' ? undefined : this.error('return-nothing', position, { name, expected: returns.name });
		const given = this.value(value);
		if (returns.kind === 'void') this.error('return-value', position, { name });
		else statement.value = this.assignable(given, returns, position, name, 'return');
	}

	/** @param {import('./ast.js').Declare} statement */
	declare(statement) {
		const { name, position, constant } = statement;
		if (statement.value) {
			statement.value = this.initial(statement.value, statement.declared, position, name, (type) => (statement.declared = type));
			if (this.isC) this.sequence(statement.value);
		} else if (constant && this.isC) {
			this.error('const-empty', position, { name });
		}
		const { declared } = statement;
		this.sized(declared, position, name);
		if (['array', 'record', 'pointer'].includes(declared.kind)) this.program.compound = true;
		if (constant && !this.isC && statement.value && !isConstant(statement.value)) this.error('const-value', position, { name });
		if (!this.isC && isBuiltin(name)) this.error('name-taken', position, { name });
		// Una variable de una función de C puede llamarse igual que otra función; aquí no, que confunde.
		if (this.scopes[0].has(name) || (!this.isC && this.find(name)) || this.functions.has(name)) this.error('duplicate', position, { name });
		statement.variable = { name, type: declared, constant, slot: this.slots++, position };
		this.scopes[0].set(name, statement.variable);
	}

	/**
	 * El valor inicial de una variable, que en C puede ser una lista o, para un vector de caracteres, un texto.
	 * @param {Expression} value @param {Type} type @param {Position} position @param {string} name
	 * @param {(type: Type) => void} [resize] Cuando el tamaño del vector sale de la lista. @returns {Expression}
	 */
	initial(value, type, position, name, resize) {
		if (type.kind === 'array') {
			const of = /** @type {Type} */ (type.of);
			if (value.kind === 'literal' && value.type.kind === 'string' && of.kind === 'char') {
				const codes = [...encode(String(value.value)), 0];
				if (type.length === null) resize?.(type = arrayC(of, codes.length));
				else if (codes.length > Number(type.length)) this.error('text-long', value.position, { name, size: Number(type.length), needs: codes.length });
				return { kind: 'list', position, type, items: codes.map((code) => ({ kind: 'literal', position, type: C.char, value: code })) };
			}
			if (value.kind !== 'list') {
				this.value(value);
				this.error(of.kind === 'char' ? 'string-assign' : 'list-type', value.position, { name });
				return { ...value, type: UNKNOWN };
			}
			if (type.length === null && value.items.length > 0) resize?.(arrayC(of, value.items.length));
			else if (value.items.length > Number(type.length)) this.error('list-extra', value.items[Number(type.length)].position, { name, size: Number(type.length), found: value.items.length });
			return { ...value, type, items: value.items.map((item) => this.initial(item, of, item.position, name)) };
		}
		if (value.kind !== 'list') return this.assignable(this.value(value), type, position, name);
		const { fields } = type;
		if (type.kind !== 'record' || !fields) {
			this.error('list-scalar', value.position, { name, type: type.name });
			return { ...value, type: UNKNOWN };
		}
		if (value.items.length > fields.length) {
			this.error('list-extra', value.items[fields.length].position, { name, size: fields.length, found: value.items.length });
			return { ...value, type: UNKNOWN };
		}
		return { ...value, type, items: value.items.map((item, index) => this.initial(item, fields[index].type, item.position, `${name}.${fields[index].name}`)) };
	}

	/** @param {import('./ast.js').ExpressionStatement} statement */
	expressionStatement(statement) {
		const { value, position } = statement;
		if (!this.isC && value.kind === 'call') {
			// Una función sola en una línea: lo que devuelve se pierde.
			statement.value = this.call(value, true);
			return;
		}
		statement.value = this.raw(value);
		if (!this.isC) return;
		this.sequence(statement.value);
		this.useless(statement.value, position);
	}

	/** Avisa de una expresión que no hace nada: `x == 5;`. @param {Expression} value */
	useless(value, position = value.position) {
		if (value.type === UNKNOWN || ['assign', 'step', 'call'].includes(value.kind)) return;
		if (value.kind === 'binary' && value.op === '==') this.warn('useless-comparison', value.position);
		else this.warn('useless', position);
	}

	/** `if (x > 0);`: el `;` es todo lo que depende de la condición. @param {import('./ast.js').Block} body @param {string} what @param {Position} position */
	emptyBody(body, what, position) {
		if (body.body.length === 1 && body.body[0].kind === 'empty') this.warn('empty-body', position, { what });
	}

	/** @param {Statement} body */
	loopBody(body) {
		this.inside.push('loop');
		this.statement(body);
		this.inside.pop();
	}

	/** @param {import('./ast.js').Count} statement */
	count(statement) {
		const { variable, position } = statement;
		statement.variable = /** @type {import('./ast.js').Name} */ (this.target(variable));
		const { type = UNKNOWN } = statement.variable;
		if (type !== UNKNOWN && type.kind !== 'int') this.error('for-variable', variable.position, { name: variable.name, found: type.name });
		for (const part of /** @type {const} */ (['from', 'to', 'by'])) {
			const value = statement[part];
			if (!value) continue;
			const checked = this.value(value);
			if (checked.type && checked.type !== UNKNOWN && checked.type.kind !== 'int') this.error('for-bounds', value.position, { found: checked.type.name });
			statement[part] = checked;
		}
		const { by } = statement;
		if (by?.kind === 'literal' && by.value === 0) this.error('for-step-zero', position);
		this.loopBody(statement.body);
	}

	/** @param {import('./ast.js').Switch} statement */
	choice(statement) {
		statement.value = this.whole(statement.value);
		const { type = UNKNOWN } = statement.value;
		if (isReal(type) || ['string', 'pointer', 'record'].includes(type.kind)) this.error('switch-type', statement.position, { found: type.name });
		/** @type {Set<number | string>} */
		const seen = new Set();
		this.inside.push('switch');
		statement.cases.forEach((option, index) => {
			const { position } = option;
			if (option.value === null) {
				if (seen.has('default')) this.error('case-repeated', position, { value: 'default' });
				seen.add('default');
			} else {
				option.value = this.value(option.value);
				const value = constantValue(option.value);
				if (value === null) {
					if (option.value.type !== UNKNOWN) this.error('case-constant', position);
				} else {
					if (seen.has(value)) this.error('case-repeated', position, { value });
					seen.add(value);
				}
			}
			this.scope(() => option.body.forEach((inner) => this.statement(inner)));
			// Sin `break`, sigue con el caso de abajo. Varios `case` seguidos para lo mismo no avisan.
			const last = option.body.at(-1);
			if (last && index < statement.cases.length - 1 && !leaves(last)) this.warn('case-without-break', position);
		});
		this.inside.pop();
	}

	/** @param {Expression} expression */
	condition(expression) {
		return this.truth(this.whole(expression));
	}

	/** @param {Expression} value Ya comprobado. */
	truth(value) {
		const { type = UNKNOWN } = value;
		if (type === UNKNOWN) return value;
		if (this.isC) {
			if (value.kind === 'assign' && value.op === null) this.warn('assign-in-condition', value.position);
			if (type.kind === 'string' || type.kind === 'record') this.error('condition-type', value.position, { found: type.name });
		} else if (type.kind !== 'bool') {
			this.error('condition-type', value.position, { found: type.name });
		}
		return value;
	}

	// ── Expresiones ───────────────────────────────────────────────────────────────────────────────

	/** Una expresión entera, con lo que hay que mirar en ella de una vez. @param {Expression} expression */
	whole(expression) {
		const value = this.value(expression);
		if (this.isC) this.sequence(value);
		return value;
	}

	/** El valor de una expresión. En C, el de un vector es la dirección de su primera posición. @param {Expression} expression @returns {Expression} */
	value(expression) {
		const value = this.raw(expression);
		const { type = UNKNOWN } = value;
		if (type.kind === 'void') {
			this.error('no-result', value.position, { name: written(expression, this.isC).replace(/\(.*/s, '') });
			return { ...value, type: UNKNOWN };
		}
		if (!this.isC || type.kind !== 'array') return value;
		const to = pointerC(/** @type {Type} */ (type.of), this.frozen(value) !== null);
		return { kind: 'cast', to, written: false, position: value.position, value, type: to };
	}

	/** Una expresión, sin convertir los vectores. @param {Expression} expression @returns {Expression} */
	raw(expression) {
		switch (expression.kind) {
			case 'literal':
				return expression;
			case 'name':
				return this.name(expression);
			case 'unary':
				return this.unary(expression);
			case 'binary':
				return this.binary(expression);
			case 'call':
				return this.call(expression, false);
			case 'cast':
				return this.cast(expression);
			case 'assign':
				return this.assign(expression);
			case 'step': {
				const target = this.target(expression.target);
				const { type = UNKNOWN } = target;
				if (type.kind === 'array' || type.kind === 'record' || type.to?.kind === 'void') {
					this.error('operand-type', expression.position, { op: expression.by > 0 ? '++' : '--', found: type.name });
					return { ...expression, target, type: UNKNOWN };
				}
				return { ...expression, target, type };
			}
			case 'address':
				return this.address(expression);
			case 'deref': {
				const value = this.value(expression.value);
				const { type = UNKNOWN } = value;
				if (type === UNKNOWN) return { ...expression, value, type };
				if (type.kind !== 'pointer') {
					this.error('not-pointer', expression.position, { name: written(expression.value, this.isC), found: type.name });
					return { ...expression, value, type: UNKNOWN };
				}
				return { ...expression, value, type: this.pointed(type, expression.position) };
			}
			case 'index':
				return this.index(expression);
			case 'field':
				return this.field(expression);
			case 'sizeof':
				return this.sizeof(expression);
			case 'list':
				throw new Error('Una lista solo puede estar en una declaración.');
		}
	}

	/** A lo que apunta un puntero, si se puede usar. @param {Type} type @param {Position} position @returns {Type} */
	pointed(type, position) {
		const to = /** @type {Type} */ (type.to);
		if (to.kind === 'void') this.error('void-pointer', position);
		else if (to.kind === 'record' && to.fields?.length === 0) this.error('record-unknown', position, { name: to.name });
		else return to;
		return UNKNOWN;
	}

	/** @param {import('./ast.js').Cast} expression @returns {Expression} */
	cast(expression) {
		const { to, position } = expression;
		const value = this.value(expression.value);
		const { type = UNKNOWN } = value;
		if (type === UNKNOWN) return { ...expression, value, type: to };
		if (type.kind === 'string' && to.kind !== 'pointer') this.error('cast-string', position);
		else if (type.kind === 'record' || to.kind === 'record' || to.kind === 'array' || (isPointer(type) !== isPointer(to) && !isZero(value) && type.kind !== 'string') || (isPointer(type) && isPointer(to) && !sameType(type, to))) {
			this.error('cast-type', position, { found: type.name, to: to.name });
			return { ...expression, value, type: UNKNOWN };
		}
		return { ...expression, value, type: to };
	}

	/** @param {import('./ast.js').Address} expression @returns {Expression} */
	address(expression) {
		const { target, position } = expression;
		this.program.compound ||= !this.isC;
		if (!isPlace(target)) {
			this.raw(target);
			this.error('address', position);
			return { ...expression, type: UNKNOWN };
		}
		const place = this.raw(target);
		const { type = UNKNOWN } = place;
		if (type === UNKNOWN) return { ...expression, type };
		if (place.kind === 'literal' || (place.kind === 'index' && place.object.type?.kind === 'string')) {
			this.error('address', position);
			return { ...expression, type: UNKNOWN };
		}
		const frozen = this.frozen(place);
		if (!this.isC && frozen) {
			this.error(frozen.code, position, { name: frozen.name });
			return { ...expression, type: UNKNOWN };
		}
		return { ...expression, target: place, type: this.isC ? pointerC(type, frozen !== null) : { kind: 'pointer', name: `pointer to ${type.name}`, to: type } };
	}

	/** @param {import('./ast.js').Index} expression @returns {Expression} */
	index(expression) {
		const { position } = expression;
		const object = this.raw(expression.object);
		const index = this.value(expression.index);
		const { type = UNKNOWN } = object;
		const { type: by = UNKNOWN } = index;
		if (by !== UNKNOWN && (this.isC ? !['int', 'char', 'enum', 'bool'].includes(by.kind) : by.kind !== 'int')) this.error('index-type', index.position, { found: by.name });
		const made = { ...expression, object, index };
		if (type === UNKNOWN) return { ...made, type };
		if (type.kind === 'array') return { ...made, type: type.of };
		if (type.kind === 'pointer') return { ...made, type: this.pointed(type, position) };
		if (type.kind === 'string' && !this.isC) return { ...made, type: PSEUDO.char };
		this.error('not-vector', position, { name: written(expression.object, this.isC), found: type.name });
		return { ...made, type: UNKNOWN };
	}

	/** @param {import('./ast.js').Field} expression @returns {Expression} */
	field(expression) {
		const { name, arrow, position } = expression;
		const object = arrow ? this.value(expression.object) : this.raw(expression.object);
		const { type = UNKNOWN } = object;
		const made = { ...expression, object };
		if (type === UNKNOWN) return { ...made, type };
		const text = written(expression.object, this.isC);
		const record = type.kind === 'pointer' ? this.pointed(type, position) : type;
		if (record === UNKNOWN) return { ...made, type: UNKNOWN };
		if (record.kind !== 'record') {
			this.error('not-record', position, { name: text, found: type.name });
			return { ...made, type: UNKNOWN };
		}
		const found = findField(record, name);
		if (!found && record.fields?.length === 0) {
			this.error('record-unknown', position, { name: record.name });
			return { ...made, type: UNKNOWN };
		}
		if (!found) {
			const fields = /** @type {NonNullable<Type['fields']>} */ (record.fields);
			const guess = closest(name, fields.map((field) => field.name));
			this.error(guess ? 'unknown-field-guess' : 'unknown-field', position, { name, type: record.name, fields: fields.map((field) => field.name).join(', '), ...(guess ? { guess } : {}) });
			return { ...made, type: UNKNOWN };
		}
		if ((type.kind === 'pointer') !== arrow) {
			const use = !this.isC ? `${text}^.${name}` : arrow ? `${text}.${name}` : `${text}->${name}`;
			this.error(arrow ? 'dot-instead' : 'arrow-instead', position, { name: text, use });
			return { ...made, type: UNKNOWN };
		}
		return { ...made, type: found.type };
	}

	/** `sizeof` se sabe sin ejecutar: queda como un número. @param {import('./ast.js').Sizeof} expression @returns {Expression} */
	sizeof({ of, position }) {
		/** @type {Type} */
		let type;
		let size;
		if ('position' in of) {
			const value = this.raw(of);
			type = value.type ?? UNKNOWN;
			if (value.kind === 'literal' && type.kind === 'string') size = encode(String(value.value)).length + 1;
			// En un parámetro `int v[]`, es lo que ocupa una dirección, no el vector.
			if (value.kind === 'name' && type.kind === 'pointer' && type.name.includes('[')) this.warn('sizeof-param', position, { name: value.name });
		} else type = /** @type {Type} */ (of);
		if (type.kind === 'record' && type.fields?.length === 0) this.error('record-unknown', position, { name: type.name });
		return { kind: 'literal', position, type: C.int, value: size ?? bytes(type).size };
	}

	/** Por qué no se puede cambiar algo, si no se puede. @param {Expression} node @returns {{ code: string; name: string } | null} */
	frozen(node) {
		switch (node.kind) {
			case 'name':
				if (node.variable?.constant) return { code: 'assign-constant', name: node.name };
				return node.variable?.mode === 'in' ? { code: 'param-in', name: node.name } : null;
			case 'deref':
				return node.value.type?.readonly ? { code: 'assign-constant', name: written(node, this.isC) } : null;
			case 'index':
				if (node.object.type?.kind === 'pointer') return node.object.type.readonly ? { code: 'assign-constant', name: written(node, this.isC) } : null;
				return this.frozen(node.object);
			case 'field':
				if (node.arrow) return node.object.type?.readonly ? { code: 'assign-constant', name: written(node, this.isC) } : null;
				return this.frozen(node.object);
			default:
				return null;
		}
	}

	/** @param {import('./ast.js').Name} expression @returns {Expression} */
	name(expression) {
		const { name, position } = expression;
		const found = this.find(name);
		if (!found) {
			this.undeclared(name, position);
			return { ...expression, type: UNKNOWN };
		}
		if ('value' in found) return { kind: 'literal', position, type: found.type, value: found.value };
		return { ...expression, variable: found, type: found.type };
	}

	/** @param {string} name @param {Position} position */
	undeclared(name, position) {
		if (this.unknown.has(name)) return;
		this.unknown.add(name);
		if (this.isC && (name === 'true' || name === 'false')) return this.error('needs-include', position, { name, header: 'stdbool.h' });
		if (this.functions.has(name) || (!this.isC && isBuiltin(name))) return this.error('call-parentheses', position, { name });
		const guess = closest(name, this.scopes.flatMap((scope) => [...scope.keys()]));
		if (guess) this.error('undeclared-guess', position, { name, guess });
		else this.error('undeclared', position, { name });
	}

	/** Lo que recibe un valor: una variable que no sea constante, o una parte de ella. @param {Expression} expression @returns {Expression} */
	target(expression) {
		if (!isPlace(expression)) {
			this.error('assign-target', expression.position);
			return { ...expression, type: UNKNOWN };
		}
		const found = this.raw(expression);
		if (found.type === UNKNOWN) return found;
		const frozen = found.kind === 'literal' ? { code: 'assign-constant', name: written(expression, this.isC) } : this.frozen(found);
		if (!frozen) return found;
		this.error(frozen.code, expression.position, { name: frozen.name });
		return { ...expression, type: UNKNOWN };
	}

	/** @param {import('./ast.js').Assign} expression @returns {Expression} */
	assign(expression) {
		const { op, position } = expression;
		const target = this.target(expression.target);
		const { type = UNKNOWN } = target;
		const name = written(expression.target, this.isC);
		const value = this.value(expression.value);
		if (type.kind === 'array') {
			this.error(this.isC && isText(type) ? 'string-assign' : 'vector-assign', position, { name });
			return { ...expression, target, value, type: UNKNOWN };
		}
		if (op === null) return { ...expression, target, value: this.assignable(value, type, position, name), type };
		// `x += y` es `x = x + y`, con las mismas conversiones.
		const sum = this.operate({ kind: 'binary', op, text: op, position, left: target, right: value });
		return { ...expression, op: null, target, value: this.convert(sum, type), type };
	}

	/**
	 * Un valor que se guarda en una variable (o constante) de un tipo, que se da a una función o que devuelve.
	 * @param {Expression} value @param {Type} type @param {Position} position @param {string} name
	 * @param {'assign' | 'argument' | 'return'} [use] @returns {Expression}
	 */
	assignable(value, type, position, name, use = 'assign') {
		const { type: found = UNKNOWN } = value;
		if (type === UNKNOWN || found === UNKNOWN) return value;
		const fail = (/** @type {Position} */ at) => {
			this.error(`${use}-type`, at, { name, expected: type.name, found: found.name });
			return value;
		};
		if (this.isC) {
			if (found.kind === 'string') {
				if (type.kind === 'pointer' && type.to?.kind === 'char') return this.convert(value, type);
				if (type.kind !== 'char') return fail(value.position);
				this.error('char-from-string', value.position, { name });
				return value;
			}
			if (type.kind === 'record' || found.kind === 'record') return sameType(type, found) ? value : fail(value.position);
			if (type.kind === 'pointer') {
				if (isZero(value)) return this.convert(value, type);
				if (found.kind !== 'pointer') {
					if (sameType(/** @type {Type} */ (type.to), found) && isPlace(value)) this.error('pointer-from-value', value.position, { name: written(value, true) });
					else return fail(value.position);
				} else if (!sameType(type, found)) return fail(value.position);
				else if (found.readonly && !type.readonly) this.error('const-lost', value.position);
				return this.convert(value, type);
			}
			if (found.kind === 'pointer') {
				if (type.kind !== 'bool') this.error('value-from-pointer', value.position, { name: written(value, true) });
				return this.convert(value, type);
			}
			// `float media = 5 / 2;`: la división ya ha perdido los decimales.
			if (isReal(type) && value.kind === 'binary' && value.op === '/' && !isReal(found)) this.warn('integer-division', value.position);
			return this.convert(value, type);
		}
		if (type.kind === 'array' && found.kind === 'array' && type.length === null && sameType(/** @type {Type} */ (type.of), /** @type {Type} */ (found.of))) return value;
		if (sameType(found, type)) return value;
		if (use !== 'assign') return fail(value.position);
		if (type.kind === 'double' && found.kind === 'int') this.error('assign-integer-to-real', position, { name });
		else if (type.kind === 'int' && found.kind === 'double') this.error('assign-real-to-integer', position, { name });
		else fail(position);
		return value;
	}

	/** La conversión que C hace sola. @param {Expression} value @param {Type} to @returns {Expression} */
	convert(value, to) {
		const { type = UNKNOWN } = value;
		// La memoria recién reservada (`void *`) sabe para qué es cuando se guarda en un puntero.
		const typed = type.kind === 'pointer' && type.to?.kind === 'void' && to.to?.kind !== 'void';
		if (type === UNKNOWN || to === UNKNOWN || (type.kind === to.kind && !typed)) return value;
		return { kind: 'cast', to, written: false, position: value.position, value, type: to };
	}

	/** @param {import('./ast.js').Unary} expression @returns {Expression} */
	unary(expression) {
		const { op, text, position } = expression;
		const value = this.value(expression.value);
		const { type = UNKNOWN } = value;
		if (type === UNKNOWN) return { ...expression, value, type };
		if (this.isC) {
			if (['string', 'record'].includes(type.kind) || (op !== '!' && type.kind === 'pointer')) {
				this.error('operand-type', position, { op: text, found: type.name });
				return { ...expression, value, type: UNKNOWN };
			}
			if (op === '!') return { ...expression, value, type: C.int };
			const promoted = isReal(type) ? type : C.int;
			return { ...expression, value: this.convert(value, promoted), type: promoted };
		}
		const right = op === '!' ? type.kind === 'bool' : type.kind === 'int' || type.kind === 'double';
		if (right) return { ...expression, value, type };
		// `not a = b` niega solo `a`: hacen falta paréntesis.
		this.error(op === '!' ? 'not-type' : 'operand-type', position, { op: text, found: type.name });
		return { ...expression, value, type: UNKNOWN };
	}

	/** @param {import('./ast.js').Binary} expression @returns {Expression} */
	binary(expression) {
		return this.operate({ ...expression, left: this.value(expression.left), right: this.value(expression.right) });
	}

	/** Comprueba los dos lados de un operador, ya comprobados. @param {import('./ast.js').Binary} expression @returns {Expression} */
	operate(expression) {
		const { op, text, position, left, right } = expression;
		const { type: a = UNKNOWN } = left;
		const { type: b = UNKNOWN } = right;
		const isComparison = ['==', '!=', '<', '<=', '>', '>='].includes(op);
		const isLogic = op === '&&' || op === '||';
		if (a === UNKNOWN || b === UNKNOWN) return { ...expression, type: !this.isC && (isComparison || isLogic) ? PSEUDO.boolean : UNKNOWN };
		const chained = isComparison && [left, right].some((side) => side.kind === 'binary' && ['<', '<=', '>', '>='].includes(side.op)) && op !== '==' && op !== '!=';

		if (this.isC) {
			const wrong = (/** @type {string} */ code) => {
				this.error(code, position, { op: text, left: a.name, right: b.name });
				return { ...expression, type: UNKNOWN };
			};
			if (a.kind === 'string' || b.kind === 'string') return wrong(isComparison && [a, b].every(({ kind, to }) => kind === 'string' || to?.kind === 'char') ? 'string-compare' : 'string-operator');
			if (a.kind === 'record' || b.kind === 'record') return wrong(isComparison ? 'record-compare' : 'record-operator');
			if (isLogic) return { ...expression, type: C.int };
			if (chained) this.warn('chained', position);
			if (isPointer(a) || isPointer(b)) {
				const both = isPointer(a) && isPointer(b);
				// Dos vectores no se comparan así: solo se vería si son el mismo.
				const whole = (/** @type {Expression} */ side) => side.kind === 'cast' && !side.written && side.value.type?.kind === 'array';
				if (isComparison && both && [left, right].every((side) => whole(side) || side.type?.name.includes('['))) return wrong(a.to?.kind === 'char' ? 'string-compare' : 'vector-compare');
				if (isComparison) return (both ? sameType(a, b) : ['==', '!='].includes(op) && (isZero(left) || isZero(right))) ? { ...expression, type: C.int } : wrong('pointer-operator');
				if (both) return op === '-' && sameType(a, b) && a.to?.kind !== 'void' ? { ...expression, type: C.int } : wrong('pointer-operator');
				const [pointer, by] = isPointer(a) ? [a, b] : [b, a];
				if (pointer.to?.kind === 'void' || isReal(by) || !(op === '+' || (op === '-' && isPointer(a)))) return wrong('pointer-operator');
				return { ...expression, type: pointer };
			}
			// Como en C: si hay un `double`, los dos lo son; si no, un `float`; si no, enteros.
			const common = [a, b].some(({ kind }) => kind === 'double') ? C.double : [a, b].some(({ kind }) => kind === 'float') ? C.float : C.int;
			if (op === '%' && common !== C.int) {
				this.error('mod-real', position, { op: text });
				return { ...expression, type: UNKNOWN };
			}
			// `5 / 2 * 1.5`: la división ya se ha hecho entre enteros.
			for (const side of [left, right]) {
				if (common !== C.int && side.kind === 'binary' && side.op === '/' && side.type?.kind === 'int') this.warn('integer-division', side.position);
			}
			return { ...expression, left: this.convert(left, common), right: this.convert(right, common), type: isComparison ? C.int : common };
		}

		const fail = (/** @type {string} */ code) => {
			this.error(code, position, { op: text, left: a.name, right: b.name });
			return { ...expression, type: isComparison || isLogic ? PSEUDO.boolean : UNKNOWN };
		};
		if (isLogic) return a.kind === 'bool' && b.kind === 'bool' ? { ...expression, type: PSEUDO.boolean } : fail('logic-types');
		if (chained) return fail('chained-types');
		if ((a.kind === 'int' && b.kind === 'double') || (a.kind === 'double' && b.kind === 'int')) return fail('mixed-types');
		if (!sameType(a, b)) return fail('different-types');
		if (a.kind === 'array') return fail(isComparison ? 'vector-compare' : 'vector-operator');
		if (a.kind === 'record') return fail(isComparison ? 'record-compare' : 'record-operator');
		if (a.kind === 'pointer' && op !== '==' && op !== '!=') return fail('pointer-operator');
		if (isComparison) return { ...expression, type: PSEUDO.boolean };
		if (a.kind !== 'int' && a.kind !== 'double') return fail(a.kind === 'string' ? 'string-operator' : 'arithmetic-types');
		if (op === '/' && a.kind === 'int') return fail('slash-integers');
		if ((op === 'div' || op === '%') && a.kind === 'double') return fail('div-reals');
		return { ...expression, type: a };
	}

	// ── Llamadas ──────────────────────────────────────────────────────────────────────────────────

	/** @param {import('./ast.js').Call} expression @param {boolean} alone Está sola en una línea. @returns {Expression} */
	call(expression, alone) {
		const { name, position, args } = expression;
		if (this.isC) {
			if (name === 'printf' || name === 'scanf') return this.console(expression, name);
			const own = this.functions.get(name);
			if (own) return this.own(expression, own);
			if (Object.hasOwn(LIBRARY, name)) return this.library(expression);
			args.forEach((arg) => this.value(arg));
			const guess = closest(name, ['printf', 'scanf', ...this.functions.keys(), ...Object.keys(LIBRARY)]);
			if (isBuiltin(name)) this.error('function-from-pseudocode', position, { name, use: name.startsWith('read') ? 'scanf' : name.startsWith('write') ? 'printf' : /** @type {Record<string, string>} */ ({ length: 'strlen', concat: 'strcat', alloc: 'malloc', address: '"&"' })[name] ?? '(int), (float)…' });
			else if (C_LIBRARY.has(name)) this.error('outside-function', position, { name });
			else if (guess) this.error('unknown-function-guess', position, { name, guess });
			else this.error('unknown-function', position, { name });
			return { ...expression, type: UNKNOWN };
		}
		const own = this.functions.get(name);
		if (own) {
			if (own.first.returns.kind === 'void' && !alone) this.error('no-result', position, { name });
			if (own.first.returns.kind !== 'void' && alone) this.error('result-lost', position, { name });
			return this.own(expression, own);
		}
		if (name === 'alloc') return this.alloc(expression, alone);
		if (name === 'address') {
			if (args.length !== 1) {
				this.error('argument-count', position, { name, expected: 1, found: args.length });
				return { ...expression, type: UNKNOWN };
			}
			if (alone) this.error('result-lost', position, { name });
			return this.address({ kind: 'address', position, target: args[0] });
		}
		const known = Object.hasOwn(BUILTIN, name) ? BUILTIN[name] : null;
		if (!known) {
			args.forEach((arg) => this.value(arg));
			const guess = closest(name, [...this.functions.keys(), ...Object.keys(BUILTIN), ...PLACES]);
			if (name === 'printf' || name === 'scanf') this.error('function-from-c', position, { name, use: name === 'printf' ? 'writeInteger, writeString…' : 'readInteger, readReal…' });
			else if (Object.hasOwn(LIBRARY, name)) this.error('function-from-c', position, { name, use: /** @type {Record<string, string>} */ ({ strlen: 'length', strcat: 'concat', strcpy: '":="', strcmp: '"="', malloc: 'alloc' })[name] ?? 'readInteger, readString…' });
			else if (guess) this.error('unknown-function-guess', position, { name, guess });
			else this.error('unknown-function', position, { name });
			return { ...expression, type: UNKNOWN };
		}
		const type = known.gives ?? UNKNOWN;
		if (known.gives && alone) this.error('result-lost', position, { name });
		if (!known.gives && !alone) this.error('no-result', position, { name });
		if (args.length !== known.takes.length) {
			const [first, second] = args;
			if (name.startsWith('read')) this.error('read-arguments', position, { name });
			else if (args.length === 2 && first.kind === 'literal' && second.kind === 'literal' && first.type.kind === 'int' && second.type.kind === 'int') {
				this.error('decimal-comma', first.position, { text: `${first.value},${second.value}`, expected: `${first.value}.${second.value}` });
			} else this.error('argument-count', position, { name, expected: known.takes.length, found: args.length });
			return { ...expression, type };
		}
		if (name === 'assert') return { ...expression, args: [this.condition(args[0])], type };
		const checked = args.map((arg, index) => {
			const value = this.value(arg);
			const { type: found = UNKNOWN } = value;
			const expected = known.takes[index];
			if (found === UNKNOWN || sameType(found, expected)) return value;
			const write = Object.keys(BUILTIN).find((other) => other.startsWith('write') && sameType(BUILTIN[other].takes[0], found));
			if (name.startsWith('write') && write) this.error('write-type', arg.position, { name, expected: expected.name, found: found.name, use: write });
			else this.error('argument-type', arg.position, { name, expected: expected.name, found: found.name });
			return value;
		});
		return { ...expression, args: checked, type };
	}

	/** Una función del programa. @param {import('./ast.js').Call} expression @param {{ first: Function; made: Function | null }} own @returns {Expression} */
	own(expression, { first, made }) {
		const { name, position, args } = expression;
		const { returns } = first;
		// En un programa de varios archivos, puede estar en otro.
		const outside = made ? undefined : this.elsewhere.get(name);
		if (outside && (outside.returns.name !== returns.name || outside.params.map(({ type }) => type.name).join() !== first.params.map(({ type }) => type.name).join())) {
			this.error('prototype-mismatch', first.position, { name, line: outside.position.line });
		}
		const called = made ?? first;
		const type = this.isC || returns.kind !== 'void' ? returns : UNKNOWN;
		// En C, una función se puede usar desde la línea en que se nombra por primera vez.
		const { line, column } = first.position;
		if (this.isC && (first.position.order !== undefined && position.order !== undefined ? first.position.order > position.order : line > position.line || (line === position.line && column > position.column))) this.error('function-late', position, { name });
		else if (!made && !outside) this.error('prototype-only', position, { name });
		if (args.length !== called.params.length) {
			args.forEach((arg) => this.raw(arg));
			this.error('argument-count', position, { name, expected: called.params.length, found: args.length });
			return { ...expression, type };
		}
		const given = args.map((arg, index) => {
			const param = called.params[index];
			if (!param.mode || param.mode === 'in') return this.assignable(this.value(arg), param.type, arg.position, name, 'argument');
			// Los parámetros de salida necesitan una variable: es la que va a cambiar.
			const target = isPlace(arg) ? this.target(arg) : this.value(arg);
			if (target.type === UNKNOWN) return target;
			if (!isPlace(target) || (target.kind === 'index' && target.object.type?.kind === 'string')) this.error('argument-target', arg.position, { name, param: param.name, mode: param.mode });
			else this.assignable(target, param.type, arg.position, name, 'argument');
			return target;
		});
		return { ...expression, args: given, type, calls: outside ?? called };
	}

	/** Una función de una biblioteca de C. @param {import('./ast.js').Call} expression @returns {Expression} */
	library(expression) {
		const { name, position, args } = expression;
		const { header, takes, gives } = LIBRARY[name];
		if (!this.program.includes.has(header) && !this.unknown.has(name)) {
			this.unknown.add(name);
			this.error('needs-include', position, { name, header });
		}
		if (args.length !== takes.length) {
			this.error('argument-count', position, { name, expected: takes.length, found: args.length });
			return { ...expression, type: gives };
		}
		if (name === 'assert') return { ...expression, args: [this.truth(this.value(args[0]))], type: gives };
		const given = args.map((arg, index) => {
			if (name !== 'fgets' || index !== 2) return this.assignable(this.value(arg), takes[index], arg.position, name, 'argument');
			if (arg.kind !== 'name' || arg.name !== 'stdin') this.error('fgets-stdin', arg.position);
			return arg;
		});
		return { ...expression, args: given, type: gives };
	}

	/** `alloc(p)` y `alloc(p, n)`. @param {import('./ast.js').Call} expression @param {boolean} alone @returns {Expression} */
	alloc(expression, alone) {
		const { name, position, args } = expression;
		const made = { ...expression, type: UNKNOWN };
		if (!alone) this.error('no-result', position, { name });
		if (args.length !== 1 && args.length !== 2) {
			this.error('argument-count', position, { name, expected: 1, found: args.length });
			return made;
		}
		const target = this.target(args[0]);
		if (target.type !== UNKNOWN && target.type?.kind !== 'pointer') this.error('alloc-target', args[0].position);
		made.args = [target, ...args.slice(1).map((arg) => this.assignable(this.value(arg), PSEUDO.integer, arg.position, name, 'argument'))];
		return made;
	}

	/** `printf` y `scanf`. @param {import('./ast.js').Call} expression @param {'printf' | 'scanf'} name @returns {Expression} */
	console(expression, name) {
		const { position } = expression;
		const [first, ...args] = expression.args;
		if (!this.program.includes.has('stdio.h') && !this.unknown.has(name)) {
			this.unknown.add(name);
			this.error('needs-include', position, { name, header: 'stdio.h' });
		}
		const result = { ...expression, type: C.int };
		if (first?.kind !== 'literal' || first.type.kind !== 'string') {
			this.error('format-first', position, { name });
			return result;
		}
		try {
			result.format = parseFormat(String(first.value), name, first.position);
		} catch (error) {
			if (!(error instanceof ProgramError)) throw error;
			this.errors.push(error);
			return result;
		}
		const conversions = result.format.filter((part) => part.kind === 'value');
		if (conversions.length !== args.length) {
			this.error(conversions.length > args.length ? 'format-missing' : 'format-extra', position, { name, formats: conversions.length, values: args.length });
			args.forEach((arg) => this.value(arg));
			return result;
		}
		// Un salto de línea o un espacio al final deja a `scanf` esperando más datos.
		if (name === 'scanf' && result.format.at(-1)?.kind === 'space') this.warn('scanf-trailing', first.position);
		result.args = args.map((arg, index) => (name === 'printf' ? this.printed(arg, conversions[index]) : this.read(arg, conversions[index])));
		return result;
	}

	/** @param {Expression} arg @param {import('./format.js').Conversion} conversion */
	printed(arg, conversion) {
		const value = this.value(arg);
		const { type = UNKNOWN } = value;
		if (type === UNKNOWN) return value;
		const { letter, text: format } = conversion;
		if (arg.kind === 'address') {
			this.error('printf-address', arg.position);
			return value;
		}
		const isChars = type.kind === 'string' || type.to?.kind === 'char';
		if (type.kind === 'record' || (!isChars && value.kind === 'cast' && value.value.type?.kind === 'array')) this.error('printf-whole', arg.position, { name: written(arg, true) });
		else if (type.kind === 'pointer' && !isChars) this.error('printf-pointer', arg.position, { name: written(arg, true) });
		else {
			const right = letter === 's' ? isChars : !isChars && (letter === 'f' || letter === 'lf') === isReal(type);
			if (!right) this.error('format-type', arg.position, { format, found: type.name, use: formatFor(type) });
		}
		return value;
	}

	/** @param {Expression} arg @param {import('./format.js').Conversion} conversion */
	read(arg, conversion) {
		const { letter, text: format } = conversion;
		const value = this.value(arg);
		const { type = UNKNOWN } = value;
		if (type === UNKNOWN) return value;
		if (type.kind !== 'pointer') {
			if (isPlace(value)) this.error('scanf-address', arg.position, { name: written(arg, true) });
			else this.error('scanf-target', arg.position);
			return value;
		}
		const to = /** @type {Type} */ (type.to);
		if (to.kind === 'array') {
			// `scanf("%s", &nombre)`: el vector ya es una dirección.
			this.error('scanf-string-address', arg.position, { name: written(arg, true).slice(1) });
			return value;
		}
		/** @type {Record<string, string[]>} */
		const accepts = { d: ['int', 'enum'], u: ['enum'], f: ['float'], lf: ['double'], c: ['char'], s: ['char'] };
		// `&letra` es la dirección de un solo carácter: no cabe un texto.
		const single = letter === 's' && arg.kind === 'address' && arg.target.kind !== 'index';
		if (type.readonly) this.error('const-lost', arg.position);
		else if (!accepts[letter].includes(to.kind) || single) {
			if (to.kind === 'bool') this.error('scanf-bool', arg.position);
			else if (to.kind === 'record' || to.kind === 'pointer') this.error('scanf-whole', arg.position, { found: to.name });
			else this.error('format-type', arg.position, { format, found: to.name, use: formatFor(to, true) });
		}
		return value;
	}

	/**
	 * C no dice en qué orden se calculan las partes de una expresión: si una variable cambia con `++` (o con
	 * una asignación) y se usa en otra parte de la misma, el resultado no está definido.
	 * @param {Expression} expression
	 */
	sequence(expression) {
		/** @typedef {{ changes: Map<Variable, Position>; reads: Set<Variable> }} Use */
		/** @param {Use[]} uses @param {boolean} ordered @returns {Use} */
		const join = (uses, ordered) => {
			/** @type {Use} */
			const all = { changes: new Map(), reads: new Set() };
			for (const use of uses) {
				for (const [variable, position] of use.changes) {
					if (!ordered && (all.changes.has(variable) || all.reads.has(variable))) clash(variable, position);
					all.changes.set(variable, position);
				}
				for (const variable of use.reads) {
					const changed = all.changes.get(variable);
					if (!ordered && changed && !use.changes.has(variable)) clash(variable, changed);
					all.reads.add(variable);
				}
			}
			return all;
		};
		/** @type {Set<Variable>} */
		const told = new Set();
		const clash = (/** @type {Variable} */ variable, /** @type {Position} */ position) => {
			if (told.has(variable)) return;
			told.add(variable);
			this.error('unsequenced', position, { name: variable.name });
		};
		/** @param {Expression} node @returns {Use} */
		const visit = (node) => {
			switch (node.kind) {
				case 'name':
					return { changes: new Map(), reads: new Set(node.variable ? [node.variable] : []) };
				case 'unary':
				case 'cast':
					return visit(node.value);
				case 'binary':
					return join([visit(node.left), visit(node.right)], node.op === '&&' || node.op === '||');
				case 'call':
					// Las variables que lee `scanf` cambian dentro de la llamada.
					return node.name === 'scanf' ? join([], true) : join(node.args.map(visit), false);
				case 'index':
					return join([visit(node.object), visit(node.index)], false);
				case 'field':
					return visit(node.object);
				case 'deref':
					return visit(node.value);
				case 'list':
					return join(node.items.map(visit), true);
				case 'address':
					// Dar la dirección de una variable no es leerla.
					return node.target.kind === 'name' ? join([], true) : visit(node.target);
				case 'step':
					if (node.target.kind !== 'name') return visit(node.target);
					return { changes: new Map(node.target.variable ? [[node.target.variable, node.position]] : []), reads: new Set() };
				case 'assign': {
					const use = visit(node.value);
					const variable = node.target.kind === 'name' ? node.target.variable : undefined;
					if (!variable) return join([visit(node.target), use], false);
					// `x = x + 1` está bien: primero se calcula y después se guarda. `x = x++`, no.
					if (use.changes.has(variable)) clash(variable, node.position);
					use.changes.set(variable, node.position);
					return use;
				}
				default:
					return { changes: new Map(), reads: new Set() };
			}
		};
		visit(expression);
	}
}

/** El formato que le toca a un tipo. @param {Type} type */
function formatFor(type, reading = false) {
	switch (type.kind) {
		case 'float':
			return '%f';
		case 'double':
			return reading ? '%lf' : '%f';
		case 'char':
			return '%c';
		case 'string':
		case 'pointer':
			return '%s';
		default:
			return '%d';
	}
}

/** ¿Se sale del `switch` siempre al llegar aquí? @param {Statement} statement @returns {boolean} */
function leaves(statement) {
	if (['break', 'continue', 'return'].includes(statement.kind)) return true;
	if (statement.kind === 'block') return statement.body.length > 0 && leaves(/** @type {Statement} */ (statement.body.at(-1)));
	return statement.kind === 'if' && statement.otherwise !== null && leaves(statement.then) && leaves(statement.otherwise);
}

/** ¿Hay algún `return` dentro? @param {Statement} statement @returns {boolean} */
function hasReturn(statement) {
	switch (statement.kind) {
		case 'return':
			return true;
		case 'block':
			return statement.body.some(hasReturn);
		case 'if':
			return hasReturn(statement.then) || (statement.otherwise !== null && hasReturn(statement.otherwise));
		case 'while':
		case 'do':
		case 'for':
		case 'count':
			return hasReturn(statement.body);
		case 'switch':
			return statement.cases.some(({ body }) => body.some(hasReturn));
		default:
			return false;
	}
}

/** ¿Se llega siempre a un `return`? @param {Statement[]} body @returns {boolean} */
function returnsAlways(body) {
	return body.some((statement) => {
		switch (statement.kind) {
			case 'return':
				return true;
			case 'block':
				return returnsAlways(statement.body);
			case 'if':
				return statement.otherwise !== null && returnsAlways(statement.then.body) && returnsAlways(statement.otherwise.body);
			case 'do':
				return returnsAlways(statement.body.body);
			case 'while':
				// `while (true)` solo termina con un `return` (o con un `break`).
				return statement.condition.kind === 'literal' && statement.condition.value !== 0;
			case 'switch':
				return statement.cases.some(({ value }) => value === null) && statement.cases.every(({ body: inner }, index) => returnsAlways(inner) || (index < statement.cases.length - 1 && !(inner.length > 0 && leaves(/** @type {Statement} */ (inner.at(-1))))));
			default:
				return false;
		}
	});
}

/** ¿Es algo que tiene un sitio en la memoria? @param {Expression} node */
const isPlace = (node) => ['name', 'index', 'field', 'deref'].includes(node.kind);

/** ¿Es un 0 escrito, que en C vale por `NULL`? @param {Expression} node */
const isZero = (node) => node.kind === 'literal' && node.value === 0 && (node.type.kind === 'int' || node.type.kind === 'pointer');

/** ¿Se sabe sin ejecutar el programa? @param {Expression} value @returns {boolean} */
function isConstant(value) {
	switch (value.kind) {
		case 'literal':
			return true;
		case 'name':
			return value.variable?.constant ?? true;
		case 'unary':
		case 'cast':
			return isConstant(value.value);
		case 'binary':
			return isConstant(value.left) && isConstant(value.right);
		case 'call':
			return !value.name.startsWith('read') && value.args.every(isConstant);
		default:
			return false;
	}
}

/** El valor de un `case`: un literal, con signo o sin él. @param {Expression} value @returns {number | null} */
function constantValue(value) {
	if (value.kind === 'literal' && typeof value.value === 'number' && !isReal(value.type)) return value.value;
	if (value.kind === 'cast' && !value.written) return constantValue(value.value);
	if (value.kind === 'unary' && value.op !== '!') {
		const inner = constantValue(value.value);
		return inner === null ? null : value.op === '-' ? -inner : inner;
	}
	return null;
}
