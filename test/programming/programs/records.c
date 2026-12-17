#include <stdio.h>
#include <string.h>

#define MAX 10

typedef enum { COAST, MOUNTAIN } tKind;
typedef struct {
	int day, month;
} tDate;
typedef struct {
	char name[20];
	float price;
	tDate from;
	tKind kind;
} tTrip;
typedef struct {
	tTrip trips[MAX];
	int count;
} tTable;
struct pair { int a; struct pair *other; };

void add(tTable *table, tTrip trip) {
	if (table->count < MAX) {
		table->trips[table->count] = trip;
		table->count++;
	}
}

tDate later(tDate date, int days) {
	date.day += days;
	if (date.day > 30) {
		date.day -= 30;
		date.month++;
	}
	return date;
}

void show(const tTrip *trip) {
	printf("%-8s %7.2f %02d/%02d %d\n", trip->name, trip->price, trip->from.day, (*trip).from.month, trip->kind);
}

int main() {
	tTable table;
	tTrip trip = { "Teide", 35.5, { 28, 2 }, MOUNTAIN }, copy;
	tDate *date;
	struct pair one = { 1, NULL }, two = { 2, &one };
	int i;
	table.count = 0;
	add(&table, trip);
	copy = trip;
	strcpy(copy.name, "Cies");
	copy.kind = COAST;
	copy.from = later(copy.from, 5);
	add(&table, copy);
	date = &table.trips[1].from;
	date->day++;
	for (i = 0; i < table.count; i++) show(&table.trips[i]);
	one.other = &two;
	printf("%d %d %d\n", two.other->a, one.other->other->other->a, later(*date, 30).month);
	printf("%d %d %d %d\n", (int) sizeof(tDate), (int) sizeof(tTrip), (int) sizeof(struct pair), (int) sizeof(table));
	return 0;
}
