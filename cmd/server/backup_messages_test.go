package main

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestBackupErrorTextMatchesInterface(t *testing.T) {
	read := func(locale string) map[string]string {
		t.Helper()
		contents, err := os.ReadFile(filepath.Join("..", "..", "web", "static", "i18n", locale+".json"))
		if err != nil {
			t.Fatal(err)
		}
		var catalog struct {
			Messages map[string]string `json:"serverMessages"`
		}
		if err := json.Unmarshal(contents, &catalog); err != nil {
			t.Fatal(err)
		}
		return catalog.Messages
	}
	zh, ru := read("zh-CN"), read("ru-RU")
	expected := make(map[string]string)
	for key, source := range zh {
		expected[source] = ru[key]
	}
	for source, translation := range backupMessagesRU {
		if translation == "" || expected[source] != translation {
			t.Errorf("Перевод в терминале и интерфейсе различается для %q", source)
		}
	}
	if got := backupErrorText(errors.New(zh["wrongPassword"])); got != "Неверный пароль или архив повреждён." {
		t.Fatalf("Не переведено сообщение о пароле. Получено %q", got)
	}
	const other = "open /tmp/项目/копия.tar.gz: permission denied"
	if got := backupErrorText(errors.New(other)); got != other {
		t.Fatalf("Изменился исходный путь. Получено %q", got)
	}
}
