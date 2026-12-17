#include <stdio.h>
#define TAX 0.21

int main(int argc, char **argv) {
  /* Precio de una compra, con el impuesto */
  double price, total;
  int units;
  scanf("%lf", &price);
  scanf("%d", &units);
  total = price * units * (1 + TAX);
  printf("Units: %d\n", units);
  printf("Total: %f\n", total);
  return 0;
}
