#include <stdio.h>

int factorial(int n) {
	if (n <= 1) return 1;
	return n * factorial(n - 1);
}

void move(int disks, char from, char to, char other) {
	if (disks > 0) {
		move(disks - 1, from, other, to);
		printf("%c->%c ", from, to);
		move(disks - 1, other, to, from);
	}
}

int isOdd(int n);
int isEven(int n) {
	if (n == 0) return 1;
	return isOdd(n - 1);
}
int isOdd(int n) {
	if (n == 0) return 0;
	return isEven(n - 1);
}

int fibonacci(int n) {
	if (n < 2) return n;
	return fibonacci(n - 1) + fibonacci(n - 2);
}

void binary(int n) {
	if (n > 1) binary(n / 2);
	printf("%d", n % 2);
}

int main() {
	int i;
	for (i = 0; i < 12; i++) printf("%d ", fibonacci(i));
	printf("\n%d %d %d\n", factorial(6), isEven(9), isOdd(9));
	move(4, 'A', 'C', 'B');
	printf("\n");
	binary(37);
	printf("\n");
	return 0;
}
