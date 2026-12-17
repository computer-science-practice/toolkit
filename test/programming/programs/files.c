//// stack.h
#ifndef STACK_H
#define STACK_H
#include <stdbool.h>
#define LIMIT 100

typedef struct stack tStack;

tStack *stackCreate(void);
void stackPush(tStack *s, int x);
int stackPop(tStack *s);
bool stackEmpty(const tStack *s);
void stackFree(tStack *s);

#endif

//// list.h
#ifndef LIST_H
#define LIST_H

typedef struct node {
  int item;
  struct node *next;
} tNode;

tNode *add(tNode *first, int x);

#endif

//// main.c
#include <stdio.h>
#include "stack.h"
#include "list.h"
#include "stack.h"

static const int TIMES = 2;

static void show(int x) {
  printf("<%d> ", x);
}

int main(void) {
  tStack *s = stackCreate();
  tNode n = {7, NULL};
  int x;
  while (scanf("%d", &x) == 1) {
    stackPush(s, x * TIMES);
  }
  while (!stackEmpty(s)) {
    show(stackPop(s));
  }
  printf("%d %d\n", n.item, LIMIT);
  stackFree(s);
  return 0;
}

//// list.c
#include <stdlib.h>
#include "list.h"

tNode *add(tNode *first, int x) {
  tNode *n = malloc(sizeof(tNode));
  n->item = x;
  n->next = first;
  return n;
}

//// stack.c
#include <stdlib.h>
#include <assert.h>
#include "stack.h"
#include "list.h"

static const int ZERO = 0;

struct stack {
  tNode *top;
  int size;
};

static void show(tStack *s) {
  s->size = s->size + 1 + ZERO;
}

tStack *stackCreate(void) {
  tStack *s = malloc(sizeof(tStack));
  s->top = NULL;
  s->size = 0;
  return s;
}

void stackPush(tStack *s, int x) {
  s->top = add(s->top, x);
  show(s);
}

int stackPop(tStack *s) {
  tNode *n = s->top;
  int x;
  assert(n != NULL);
  x = n->item;
  s->top = n->next;
  s->size--;
  free(n);
  return x;
}

bool stackEmpty(const tStack *s) {
  return s->size == 0;
}

void stackFree(tStack *s) {
  while (!stackEmpty(s)) {
    stackPop(s);
  }
  free(s);
}
