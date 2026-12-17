#include <stdio.h>

int main() {
  int n, sum = 0, count = 0, i;
  char sign;
  scanf(" %c", &sign);
  scanf("%d", &n);
  while (n > 0) {
    sum = sum + n % 10;
    n = n / 10;
    count = count + 1;
  }
  if (sign == '-') {
    sum = -sum;
  }
  printf("%d %d\n", sum, count);
  for (i = 10; i >= 1; i = i - 3) {
    printf("%d ", i);
  }
  printf("%d\n", i);
  for (i = 5; i <= 4; i++) {
    printf("never");
  }
  printf("%d\n%d %d\n", i, -7 / 2, -7 % 2);
  return 0;
}
