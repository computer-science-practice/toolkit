#include <stdio.h>

int main() {
  float f;
  double d;
  int i, n;
  while (scanf("%f %lf", &f, &d) == 2) {
    printf("%f %f %.0f %.1f %.2f %.3f %.10f\n", f, d, d, d, d, d, d);
    n = d;
    i = (int) (f * 10);
    printf("%d %d %d %d %d\n", n, i, f == d, f < d, (int) f / 2);
    d = -d;
    f += d;
    printf("%f %.15f %+.2f %08.2f\n", f, f / 3, d, d);
  }
  return 0;
}
