#include <stdio.h>
#include <stdbool.h>

typedef enum { WINTER, SPRING, SUMMER, AUTUMN } tSeason;

int main() {
  int month;
  tSeason season;
  bool cold;
  scanf("%d", &month);
  if (month < 1 || month > 12) {
    printf("Wrong month\n");
  } else {
    if (month == 12 || month <= 2) {
      season = WINTER;
    } else if (month <= 5) {
      season = SPRING;
    } else if (month <= 8) {
      season = SUMMER;
    } else {
      season = AUTUMN;
    }
    cold = season == WINTER || !(season < AUTUMN);
    if (cold) printf("Cold\n"); else printf("Warm\n");
    if (season > SPRING && season != AUTUMN) {
      printf("Summer\n");
    }
  }
  return 0;
}
