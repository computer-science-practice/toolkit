import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newFiles } from '../../src/system/files.js';
import { checkOrder, runOrder, sameText } from '../../src/system/order.js';
import { Shell, ShellError } from '../../src/system/shell.js';

// La comparación con un Linux de verdad está en `generadores/comun/linux`; aquí, una muestra de cada cosa.
const TREE = {
	'musica/rock.txt': 'Faro;240\nNorte;198\nFaro;305\n',
	'musica/jazz.txt': 'Quilla;410\n',
	'numeros.txt': '10\n9\n2\n',
	'saluda.sh 755': '#!/bin/bash\necho "Hola, $1"\nexit $#\n',
	'cerrado.txt 000': 'nada\n',
	enlace: '-> numeros.txt',
};
const shell = () => new Shell(newFiles(TREE));
const run = (source, input) => shell().run(source, { input });

test('órdenes, tuberías y redirecciones', () => {
	assert.equal(run('ls').out, 'cerrado.txt\nenlace\nmusica\nnumeros.txt\nsaluda.sh\n');
	assert.equal(run("cut -d';' -f1 musica/rock.txt | sort | uniq -c | sort -rn").out, '      2 Faro\n      1 Norte\n');
	assert.equal(run('sort -n < numeros.txt > orden.txt; cat orden.txt').out, '2\n9\n10\n');
	const r = run('ls noexiste > todo.txt 2>&1; cat todo.txt; echo $?');
	assert.equal(r.out, "ls: cannot access 'noexiste': No such file or directory\n0\n");
	assert.equal(run('cat cerrado.txt').err, 'cat: cerrado.txt: Permission denied\n');
	assert.equal(run('grep -c Faro musica/*.txt').out, 'musica/jazz.txt:0\nmusica/rock.txt:2\n');
	assert.equal(run('printf "a\\nb\\nc\\n" | grep -v -e a -e c').out, 'b\n');
	assert.equal(run('echo casa | sed -e s/c/m/ -e s/s/p/').out, 'mapa\n');
	assert.equal(run('find . -name "*.txt" | wc -l').out, '4\n');
});

test('guiones: variables, decisiones, bucles y funciones', () => {
	assert.deepEqual([run('./saluda.sh Ana').out, run('./saluda.sh Ana').status], ['Hola, Ana\n', 1]);
	assert.equal(run('n=0; for f in musica/*; do n=$((n + 1)); done; echo "$n archivos"').out, '2 archivos\n');
	assert.equal(run('while read -r a; do if [ "$a" -gt 5 ]; then echo "$a"; fi; done < numeros.txt').out, '10\n9\n');
	assert.equal(run('f() { local x=$1; echo "${x%.txt}"; }; f a.txt; echo "[$x]"').out, 'a\n[]\n');
	assert.equal(run('case rock.txt in *.log) echo log;; *.txt) echo texto;; esac').out, 'texto\n');
	assert.equal(run('echo "$(< numeros.txt)" | head -n 1').out, '10\n');
	assert.equal(run('echo $((10 / 0)); echo sigue').err, 'bash: 10 / 0: division by 0 (error token is "0")\n');
	assert.equal(run('read a b; echo "$b-$a"', 'uno dos tres\n').out, 'dos tres-uno\n');
});

test('lo que cambia se queda en el disco, y un intérprete no toca a otro', () => {
	const s = shell();
	s.run('mkdir -p a/b && cd a && touch b/x && chmod 640 b/x && ln b/x y');
	assert.equal(s.cwd, '/home/ana/a');
	assert.match(s.run('ls -l b').out, /^total 0\n-rw-r----- 2 ana radio 0 /);
	assert.equal(s.run('(cd b; x=1); pwd; echo "[$x]"').out, '/home/ana/a\n[]\n');
	assert.equal(s.files.snapshot()['a/y'], 'f640 = a/b/x\n');
});

test('lo que no se incluye se dice, y un bucle sin fin se para', () => {
	const code = (source) => {
		try {
			run(source);
		} catch (error) {
			if (error instanceof ShellError) return `${error.code} ${error.detail}`;
			throw error;
		}
		return '';
	};
	assert.equal(code("awk '{print $1}' numeros.txt"), 'unknown awk');
	assert.equal(code('ls --sort=size'), 'option ls --sort=size');
	assert.match(code('while true; do :; done'), /^endless/);
	assert.match(code('echo "sin cerrar'), /^unclosed/);
	assert.equal(run('nosesabe').err, 'bash: nosesabe: command not found\n');
});

test('corregir una orden: la salida, los archivos y otros datos', () => {
	const order = { archivos: TREE, otros: [{ 'musica/rock.txt': 'Boya;1\n' }] };
	const good = 'grep Faro musica/rock.txt';
	assert.deepEqual(checkOrder("sed -n '/Faro/p' musica/rock.txt", good, order), { correct: true, score: 1 });
	assert.deepEqual(checkOrder('echo Faro\\;240; echo Faro\\;305', good, order), { correct: false, score: 0, reason: 'output', detail: '', hidden: true });
	assert.equal(checkOrder('cat numeros.txt', good, order).hidden, false);
	assert.equal(checkOrder('mkdir copia', 'mkdir copias', order).detail, 'copia');
	assert.equal(checkOrder('mkdir copias; rmdir copias; mkdir copias', 'mkdir copias', { ...order, sin: ['rmdir'] }).reason, 'without');
	assert.equal(checkOrder("sed -n '/Faro/p' musica/rock.txt", good, { ...order, con: ['grep'] }).reason, 'needs');
	assert.equal(checkOrder('ls', 'ls', { ...order, carpeta: 'musica', sin: ['cd'] }).correct, true);
	assert.equal(checkOrder('ls -r musica', 'ls musica', { ...order, enorden: false }).correct, true);
});

test('corregir un guion', () => {
	const order = { archivos: TREE, guion: 'mayor.sh', pruebas: ['./mayor.sh 3 8', './mayor.sh 9 1'] };
	const good = '#!/bin/bash\nif [ "$1" -gt "$2" ]; then\n  echo "$1"\nelse\n  echo "$2"\nfi';
	assert.equal(checkOrder('(( $1 > $2 )) && echo $1 || echo $2', good, order).correct, true);
	assert.deepEqual(checkOrder('echo 8', good, order), { correct: false, score: 0, reason: 'output', detail: './mayor.sh 9 1', hidden: false });
	assert.equal(runOrder(good, order).runs.length, 2);
	assert.ok(sameText('\nuno \r\ndos\n\n', 'uno\ndos') && !sameText('uno dos', 'uno\ndos'));
});
