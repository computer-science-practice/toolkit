#include <stdio.h>
#include <string.h>
#include <ctype.h>

int vowels(const char *s) {
	int count = 0;
	while (*s != '\0') {
		char c = tolower(*s);
		if (c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u') count++;
		s++;
	}
	return count;
}

void capitals(char s[]) {
	int i;
	for (i = 0; s[i]; i++) {
		if (i == 0 || s[i - 1] == ' ') s[i] = toupper(s[i]);
	}
}

int main() {
	char word[20], text[60] = "Hola", days[][10] = { "lunes", "martes" };
	char *names[] = { "Ana", "Luis" };
	char line[80];
	int c, spaces = 0;
	scanf("%19s", word);
	while ((c = getchar()) != '\n') if (isspace(c)) spaces++;
	fgets(line, 80, stdin);
	if (line[strlen(line) - 1] == '\n') line[strlen(line) - 1] = '\0';
	strcat(text, ", ");
	strcat(text, word);
	printf("%s (%d) [%10s] [%-10s]\n", text, (int) strlen(text), word, word);
	capitals(line);
	printf("%s %d %d\n", line, vowels(line), spaces);
	printf("%d %d %d\n", strcmp(word, "hola") == 0, strcmp("ana", "luis") < 0, strcmp("b", "a") > 0);
	printf("%s %s %c %d\n", days[1], names[0], names[1][2], (int) sizeof(days));
	strcpy(word, "adiós");
	printf("%s %d\n", word, (int) strlen(word));
	for (c = 0; word[c] != '\0'; c++) printf("%c", word[c]);
	printf("\n%d %d %d\n", isdigit('5') != 0, isalpha('5') != 0, isupper('A') != 0);
	return 0;
}
