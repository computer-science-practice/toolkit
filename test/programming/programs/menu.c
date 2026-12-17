#include <stdio.h>
#include <stdbool.h>
#define LIMIT 3
#define LAST (LIMIT * 2)

const float RATE = 1.5f;

int main(void) {
  int option, total = 0, read;
  float half;
  bool stop = false;
  do {
    read = scanf("%d", &option);
    if (read != 1) break;
    switch (option) {
      case 0:
        stop = true;
        break;
      case 1:
      case 2:
        total += option;
      case LIMIT:
        total *= 2;
        break;
      default:
        if (option < 0) continue;
        total--;
    }
    printf("[%d] ", total);
  } while (!stop && total < 100);
  printf("read %d\n", read);
  half = total / 2;
  printf("%.1f %.3f %8.2f|%-8.1f|\n", half, total * RATE, total / 3.0, (float) total / 7);
  for (int i = 0, j = LAST; i < j; ++i) {
    int square = i * i;
    if (square % 2) continue;
    printf("%d%c", square, ',');
  }
  printf("%c%c %d %s \"\\\" ñ\n", 'a' + 1, 66, 'a' < 'b', "text");
  return total > 100;
}
