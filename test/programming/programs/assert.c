#include <stdio.h>
#include <assert.h>

/* Pre: n > 0 */
/* Post: cuántas cifras tiene n */
int digits(int n) {
  int total = 0, rest = n;
  assert(n > 0);
  while (rest > 0) {
    rest = rest / 10;
    total++;
  }
  assert(total > 0 && rest == 0);
  return total;
}

int main() {
  int n;
  scanf("%d", &n);
  printf("%d\n", digits(n));
  return 0;
}
