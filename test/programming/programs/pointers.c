#include <stdio.h>

void swap(int *a, int *b) {
	int other = *a;
	*a = *b;
	*b = other;
}

int *largest(int *v, int n) {
	int *best = v, *p;
	for (p = v + 1; p < v + n; p++) {
		if (*p > *best) best = p;
	}
	return best;
}

void limits(const int v[], int n, int *low, int *high) {
	int i;
	*low = *high = v[0];
	for (i = 1; i < n; i++) {
		if (v[i] < *low) *low = v[i];
		if (v[i] > *high) *high = v[i];
	}
}

int main() {
	int a = 3, b = 8, v[5] = { 4, 9, 2, 11, 6 }, low, high;
	int *p = &a, **pp = &p;
	char text[] = "abc", *q = text;
	float x = 1.5, *r = &x;
	swap(&a, &b);
	printf("%d %d %d\n", a, b, *p);
	p = &b;
	**pp += 10;
	printf("%d %d\n", b, p == &b);
	p = largest(v, 5);
	printf("%d %d %d %d\n", *p, (int) (p - v), p[-1], *(v + 2));
	limits(v, 5, &low, &high);
	printf("%d %d\n", low, high);
	p = v;
	printf("%d ", *p++);
	printf("%d ", (*p)++);
	printf("%d ", *++p);
	printf("%d\n", v[1]);
	while (*q) printf("%c.", *q++);
	*r *= 2;
	p = NULL;
	printf(" %.1f %d %d\n", x, p == NULL, !p);
	return 0;
}
