package handler

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"cyberstrike-ai/internal/backup"
	"cyberstrike-ai/internal/config"
	"cyberstrike-ai/internal/database"
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

func TestEncryptedBackupWebRoundTrip(t *testing.T) {
	t.Setenv("CSAI_SECRET_KEY", "")
	dir := t.TempDir()
	t.Chdir(dir)
	if err := os.MkdirAll("data", 0700); err != nil {
		t.Fatal(err)
	}
	cfg := &config.Config{}
	cfg.Database.Path = filepath.Join(dir, "data", "conversations.db")
	cp := filepath.Join(dir, "config with spaces.yaml")
	if err := os.WriteFile(cp, []byte("version: fixture\n"), 0600); err != nil {
		t.Fatal(err)
	}
	db, err := database.NewDB(cfg.Database.Path, zap.NewNop())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.SecretKey(); err != nil {
		t.Fatal(err)
	}
	h := NewConfigHandler(cp, cfg, nil, nil, nil, nil, nil, zap.NewNop())
	h.operations = &OperationsHandler{DB: db, Config: h}
	router := gin.New()
	h.RegisterOperationsRoutes(router.Group("/api"))
	export := func(pass string) *httptest.ResponseRecorder {
		t.Helper()
		body, err := json.Marshal(gin.H{"passphrase": pass})
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, "/api/config/backup/export", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		return w
	}
	inspect := func(data []byte, pass string) *httptest.ResponseRecorder {
		t.Helper()
		var body bytes.Buffer
		form := multipart.NewWriter(&body)
		f, err := form.CreateFormFile("file", "копия.csai-backup")
		if err != nil {
			t.Fatal(err)
		}
		if _, err = f.Write(data); err != nil {
			t.Fatal(err)
		}
		if err = form.WriteField("passphrase", pass); err != nil {
			t.Fatal(err)
		}
		if err = form.Close(); err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, "/api/config/backup/inspect", &body)
		req.Header.Set("Content-Type", form.FormDataContentType())
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		return w
	}
	for _, pass := range []string{"", "четыре", "🔑🔑🔑🔑"} {
		if w := export(pass); w.Code != http.StatusBadRequest {
			t.Fatalf("Ожидался отказ при коротком пароле, код %d", w.Code)
		}
	}
	const pass = "слово🔑12"
	w := export(pass)
	if w.Code != 200 {
		t.Fatalf("Ошибка экспорта %d. %s", w.Code, w.Body.String())
	}
	if !backup.IsEncryptedArchive(w.Body.Bytes()) || !strings.Contains(w.Header().Get("Content-Disposition"), backup.EncryptedFileExt) || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("Неверный формат или заголовки архива")
	}
	before := w.Body.Bytes()
	for _, bad := range []struct {
		data     []byte
		password string
	}{{before, ""}, {before, "incorrect"}, {[]byte("plain"), pass}} {
		if badResult := inspect(bad.data, bad.password); badResult.Code != http.StatusBadRequest {
			t.Fatalf("Некорректная копия принята, код %d", badResult.Code)
		}
	}
	if files, err := os.ReadDir(filepath.Join(dir, ".backups")); err != nil || len(files) != 0 {
		t.Fatalf("После отказа остались временные файлы. %v", err)
	}
	result := inspect(before, pass)
	if result.Code != 200 || strings.Contains(result.Body.String(), pass) {
		t.Fatalf("Ошибка проверки или раскрытие пароля, код %d", result.Code)
	}
	var info struct {
		Manifest     backup.Manifest `json:"manifest"`
		Path         string          `json:"staged_path"`
		Instructions string          `json:"instructions"`
	}
	if err := json.Unmarshal(result.Body.Bytes(), &info); err != nil {
		t.Fatal(err)
	}
	if !info.Manifest.Encrypted || !info.Manifest.SecretKeyExcluded || !strings.Contains(info.Instructions, "CSAI_BACKUP_PASSPHRASE") || !strings.Contains(info.Instructions, shellArg(cp)) {
		t.Fatal("Неверное описание архива")
	}
	if raw, err := os.ReadFile(info.Path); err != nil || !bytes.Equal(raw, before) {
		t.Fatal("Временная копия отличается от исходного зашифрованного файла")
	}
	if err := db.Ping(); err != nil {
		t.Fatal(err)
	}
}
