#include <stdio.h>

int main() {
  float grade, sum = 0;
  int i, n;
  // How many grades there are
  scanf("%d", &n);
  for (i = 1; i <= n; i++) {
    scanf("%f", &grade);
    sum = sum + grade;
  }
  if (n > 0) {
    printf("Average: %.2f\n", sum / n);
  } else {
    printf("No grades\n");
  }
  return 0;
}
