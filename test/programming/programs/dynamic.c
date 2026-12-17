#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct node {
	int value;
	struct node *next;
} tNode;
typedef struct {
	tNode *first;
	int count;
} tList;

char *copyOf(const char *text) {
	char *copy = malloc(strlen(text) + 1);
	if (copy != NULL) strcpy(copy, text);
	return copy;
}

void insert(tList *list, int value) {
	tNode *fresh = (tNode *) malloc(sizeof(tNode)), *before = NULL, *at = list->first;
	if (fresh == NULL) return;
	fresh->value = value;
	while (at != NULL && at->value < value) {
		before = at;
		at = at->next;
	}
	fresh->next = at;
	if (before == NULL) list->first = fresh;
	else before->next = fresh;
	list->count++;
}

void empty(tList *list) {
	while (list->first) {
		tNode *old = list->first;
		list->first = old->next;
		free(old);
	}
	list->count = 0;
}

int main() {
	tList list = { NULL, 0 };
	tNode *at;
	int n, i, size = 2, count = 0, *v, **rows;
	char *text = copyOf("lluvia");
	v = malloc(size * sizeof(int));
	while (scanf("%d", &n) == 1) {
		insert(&list, n);
		if (count == size) {
			size *= 2;
			v = realloc(v, size * sizeof(int));
		}
		v[count++] = n;
	}
	for (at = list.first; at != NULL; at = at->next) printf("%d ", at->value);
	printf("| ");
	for (i = 0; i < count; i++) printf("%d ", v[i]);
	printf("| %d %d %s\n", list.count, size, text);
	rows = malloc(3 * sizeof(int *));
	for (i = 0; i < 3; i++) {
		rows[i] = malloc((i + 1) * sizeof(int));
		rows[i][i] = i * i;
	}
	printf("%d\n", rows[2][2] + rows[1][1]);
	for (i = 0; i < 3; i++) free(rows[i]);
	free(rows);
	empty(&list);
	free(v);
	free(text);
	free(NULL);
	return 0;
}
