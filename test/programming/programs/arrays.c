#include <stdio.h>
#define ROWS 3
#define COLUMNS 4
#define SIZE (ROWS * COLUMNS)

void fill(int m[][COLUMNS], int rows) {
	int i, j;
	for (i = 0; i < rows; i++)
		for (j = 0; j < COLUMNS; j++) m[i][j] = i * 10 + j;
}

int total(const int v[], int n) {
	int i, sum = 0;
	for (i = 0; i < n; i++) sum += v[i];
	return sum;
}

void reverse(int v[], int n) {
	int i, other;
	for (i = 0; i < n / 2; i++) {
		other = v[i];
		v[i] = v[n - 1 - i];
		v[n - 1 - i] = other;
	}
}

int main() {
	int m[ROWS][COLUMNS], v[SIZE] = { 5, 3, 8 }, w[] = { 1, 2, 3, 4, 5 };
	float prices[2][2] = { { 1.5, 2 }, { 3 } };
	int i, j = 0;
	fill(m, ROWS);
	for (i = 0; i < ROWS; i++) {
		for (j = 0; j < COLUMNS; j++) printf("%3d", m[i][j]);
		printf(" = %d\n", total(m[i], COLUMNS));
	}
	reverse(w, 5);
	for (i = 0; i < 5; i++) printf("%d ", w[i]);
	printf("\n%d %.2f %.2f %d\n", total(v, SIZE), prices[0][1], prices[1][1], (int) (sizeof(w) / sizeof(w[0])));
	i = 0;
	v[i++] = 7;
	v[i] += 4;
	v[2]--;
	printf("%d %d %d %d\n", i, v[0], v[1], v[2]);
	return 0;
}
