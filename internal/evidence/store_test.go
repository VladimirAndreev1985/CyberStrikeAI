package evidence

import (
	"context"
	"cyberstrike-ai/internal/config"
	"database/sql"
	_ "github.com/mattn/go-sqlite3"
	"net/http"
	"strings"
	"testing"
	"time"
)

func fixture(t *testing.T) *Store {
	t.Helper()
	db, e := sql.Open("sqlite3", ":memory:")
	if e != nil {
		t.Fatal(e)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	db.Exec(`CREATE TABLE vulnerabilities(id TEXT PRIMARY KEY);INSERT INTO vulnerabilities VALUES('v')`)
	s, e := New(db, []byte(strings.Repeat("k", 32)), config.OperationsConfig{RecordHTTP: true, RecordLLM: true, MaxBodyBytes: 4096})
	if e != nil {
		t.Fatal(e)
	}
	return s
}
func TestEncryptedEvidenceIntegrityAndRetention(t *testing.T) {
	s := fixture(t)
	ctx := context.Background()
	id, e := s.Save(ctx, Record{Kind: "http", URL: "https://example.com/a?b=%2f&x=1", Identity: Identity{OwnerID: "owner"}}, Payload{RequestHeaders: http.Header{"Authorization": {"Bearer credential"}}, Request: []byte("private-body"), Response: []byte(strings.Repeat("r", 5000))})
	if e != nil {
		t.Fatal(e)
	}
	var raw []byte
	s.db.QueryRow(`SELECT payload FROM operation_evidence WHERE id=?`, id).Scan(&raw)
	if strings.Contains(string(raw), "private-body") {
		t.Fatal("plaintext stored")
	}
	r, e := s.Get(ctx, id, true)
	if e != nil || !r.Truncated || len(r.Payload.Response) != 4096 || r.Payload.RequestHeaders.Get("Authorization") != "[REDACTED]" || r.URL != "https://example.com/a?b=%2f&x=1" {
		t.Fatalf("%+v %v", r, e)
	}
	if e = s.Bind(ctx, id, "v", "proof", "fixture"); e != nil {
		t.Fatal(e)
	}
	s.db.Exec(`UPDATE operation_evidence SET created_at=?`, time.Now().AddDate(0, 0, -20).UTC().Format(time.RFC3339Nano))
	if n, e := s.Purge(ctx); e != nil || n != 0 {
		t.Fatal(n, e)
	}
	if s.Delete(ctx, id) == nil {
		t.Fatal("bound evidence deleted")
	}
	raw[len(raw)-1] ^= 1
	s.db.Exec(`UPDATE operation_evidence SET payload=? WHERE id=?`, raw, id)
	if _, e = s.Get(ctx, id, true); e == nil {
		t.Fatal("tamper accepted")
	}
}
func TestModelCredentialsRedacted(t *testing.T) {
	s := fixture(t)
	id, e := s.Save(context.Background(), Record{Kind: "llm", URL: "https://user:pass@example.com?api_key=abc"}, Payload{
		RequestHeaders: http.Header{"Authorization": {"Bearer secret-value"}},
		Request:        []byte(`{"api_key":"secret-value","access_token":"tok-12345","max_tokens":4096,"message":"secret-value"}`),
		Response:       []byte(`{"usage":{"prompt_tokens":120,"completion_tokens":80,"total_tokens":200}}`),
	})
	if e != nil {
		t.Fatal(e)
	}
	r, e := s.Get(context.Background(), id, true)
	if e != nil || strings.Contains(string(r.Payload.Request), "secret-value") || strings.Contains(string(r.Payload.Request), "tok-12345") || strings.Contains(r.URL, "abc") || strings.Contains(r.URL, "pass") {
		t.Fatal(r, e)
	}
	if !strings.Contains(string(r.Payload.Request), `"max_tokens":4096`) || !strings.Contains(string(r.Payload.Response), `"prompt_tokens":120`) || !strings.Contains(string(r.Payload.Response), `"total_tokens":200`) {
		t.Fatalf("LLM token metrics were mistakenly redacted: req=%s resp=%s", r.Payload.Request, r.Payload.Response)
	}
}

func TestProvenancePreservesRecordingPolicyAndExistingRows(t *testing.T) {
	ctx := context.Background()
	s := fixture(t)
	record := Record{Kind: "http", Source: "web_fetch", Method: "GET", URL: "https://fixture.invalid/", Status: 200}
	id, err := s.Save(ctx, record, Payload{RequestHeaders: http.Header{"Authorization": {"test-only"}}, Response: []byte(strings.Repeat("x", 4500))})
	if err != nil || id == "" {
		t.Fatalf("Сохранение тестовой записи. %v", err)
	}
	item, err := s.Get(ctx, id, true)
	if err != nil {
		t.Fatal(err)
	}
	if item.Provenance == nil || !item.Provenance.HeadersRedacted || !item.Truncated || item.Provenance.CaptureMode != CaptureModeWebFetch || item.Payload.RequestHeaders.Get("Authorization") != "[REDACTED]" {
		t.Fatal("Неверные отметки об обработке записи")
	}
	// До обновления столбца с происхождением данных не было.
	if _, err := s.db.Exec("ALTER TABLE operation_evidence DROP COLUMN provenance"); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		upgraded, err := New(s.db, []byte(strings.Repeat("k", 32)), config.OperationsConfig{})
		if err != nil {
			t.Fatal(err)
		}
		old, err := upgraded.Get(ctx, id, true)
		if err != nil {
			t.Fatal(err)
		}
		if old.SHA256 != item.SHA256 || old.Provenance == nil || old.Provenance.CaptureMode != CaptureModeWebFetch || len(old.Payload.Response) != 4096 {
			t.Fatal("Изменилась сохранённая запись")
		}
		if saved, err := upgraded.Save(ctx, record, Payload{}); err != nil || saved != "" {
			t.Fatalf("При отключённой записи появились новые данные. %v", err)
		}
	}
}
