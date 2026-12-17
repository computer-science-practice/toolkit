#include <stdio.h>
#include <stdbool.h>

#define MAX 5

const float RATE = 0.21;

int larger(int a, int b);
void line(void);
bool isPrime(int n);

/* Suma hasta n, para probar los bucles con return. */
int firstMultiple(int of, int from) {
	while (true) {
		if (from % of == 0) {
			return from;
		}
		from++;
	}
}

void line(void) {
	int i;
	for (i = 0; i < MAX; i++) printf("-");
	printf("\n");
}

int main() {
	int a, b;
	scanf("%d %d", &a, &b);
	line();
	printf("%d %d %d\n", larger(a, b), larger(larger(a, 3), b), firstMultiple(7, a));
	printf("%d %d %.2f\n", isPrime(a), isPrime(b), a * (1 + RATE));
	a = larger(a + 1, 2);
	line();
	return 0;
}

int larger(int a, int b) {
	if (a > b) return a;
	return b;
}

bool isPrime(int n) {
	int i;
	if (n < 2) return false;
	for (i = 2; i * i <= n; i++) {
		if (n % i == 0) return false;
	}
	return true;
}
