package handler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"cyberstrike-ai/internal/config"
	"cyberstrike-ai/internal/database"
	"cyberstrike-ai/internal/evidence"
	"cyberstrike-ai/internal/mcp"
	"cyberstrike-ai/internal/sandbox"
	"cyberstrike-ai/internal/security"
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

type testCatalog struct {
	tools   []mcp.Tool
	offline bool
	reads   int
}

func (f *testCatalog) GetConfigs() map[string]config.ExternalMCPServerConfig {
	return map[string]config.ExternalMCPServerConfig{"notes": {}}
}

func (f *testCatalog) GetServerTools(context.Context, string) ([]mcp.Tool, error) {
	f.reads++
	if f.offline {
		return nil, errors.New("private upstream error")
	}
	return f.tools, nil
}

func TestExternalMCPTrustRoutes(t *testing.T) {
	db, err := database.NewDB(filepath.Join(t.TempDir(), "catalog.db"), zap.NewNop())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	cfg := NewConfigHandler("", &config.Config{}, nil, nil, nil, nil, nil, zap.NewNop())
	store, sb := evidence.Default(), sandbox.Default()
	defer func() { evidence.SetDefault(store); sandbox.SetDefault(sb) }()
	if err := cfg.InitOperations(db); err != nil {
		t.Fatal(err)
	}
	catalog := &testCatalog{tools: []mcp.Tool{{Name: "read", Description: "Первая версия"}}}
	cfg.operations.catalog = catalog
	session := security.Session{Username: "viewer", UserID: "1", Scope: database.RBACScopeAll, Permissions: map[string]bool{"config:read": true}}
	router := gin.New()
	group := router.Group("/api", func(c *gin.Context) { c.Set(security.ContextSessionKey, session) })
	cfg.RegisterOperationsRoutes(group)
	// В приложении эти пути зарегистрированы рядом с другими маршрутами MCP.
	group.GET("/external-mcp/:name", func(*gin.Context) {})
	group.POST("/external-mcp/:name/stop", func(*gin.Context) {})
	group.GET("/external-mcp/stats", func(*gin.Context) {})
	request := func(method, path, body string, want int) string {
		t.Helper()
		w := httptest.NewRecorder()
		req := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		router.ServeHTTP(w, req)
		if w.Code != want || strings.Contains(w.Body.String(), "private upstream error") {
			t.Fatalf("%s %s — %d, ожидали %d, %s", method, path, w.Code, want, w.Body.String())
		}
		return w.Body.String()
	}
	const review = "external-mcp/notes/trust"
	const approve = review + "/approve"
	const health = "config/operations/health"
	request("GET", review, "", 403)
	if strings.Contains(request("GET", health, "", 200), "external_mcp_trust") {
		t.Fatal("Пользователь без прав на MCP увидел данные серверов")
	}
	session.Permissions["mcp:read"] = true
	session.Scope = database.RBACScopeOwn
	request("GET", review, "", 403)
	session.Scope = database.RBACScopeAll
	request("POST", approve, "{}", 403)
	if catalog.reads != 0 {
		t.Fatal("До проверки прав запросили список инструментов")
	}
	request("GET", "external-mcp/missing/trust", "", 404)
	read := func(method, url, body, status string) mcp.ExternalMCPTrustDiff {
		t.Helper()
		var res mcp.ExternalMCPTrustDiff
		if err := json.Unmarshal([]byte(request(method, url, body, 200)), &res); err != nil || res.Status != status {
			t.Fatalf("Ожидался статус %s, ответ %+v, ошибка %v", status, res, err)
		}
		return res
	}
	initial := read("GET", review, "", "unreviewed")
	session.Permissions["mcp:write"] = true
	payload := `{"current_catalog_sha256":"` + initial.CurrentCatalogSHA256 + `","note":"v1"}`
	request("POST", approve, "{", 400)
	accepted := read("POST", approve, payload, "trusted")
	if accepted.ApprovedBy != "viewer" || accepted.ApprovedAt == "" {
		t.Fatal("Нет сведений о сохранении эталона")
	}
	read("GET", review, "", "trusted")
	catalog.tools[0].Description = "Вторая версия"
	request("POST", approve, payload, 409)
	drift := read("GET", review, "", "drifted")
	if len(drift.Modified) != 1 || !drift.Modified[0].DescriptionChanged || drift.Modified[0].SchemaChanged {
		t.Fatalf("Ошибочное сравнение %+v", drift)
	}
	if !strings.Contains(request("GET", health, "", 200), `"drifted_servers":["notes"]`) {
		t.Fatal("Нет предупреждения о смене описания")
	}
	catalog.offline = true
	request("GET", review, "", 503)
	request("POST", approve, "{}", 503)
	data := request("GET", health, "", 200)
	if !strings.Contains(data, `"trusted":0`) || !strings.Contains(data, `"unavailable_servers":["notes"]`) {
		t.Fatal(data)
	}
	snap, err := db.GetExternalMCPTrustSnapshot("notes")
	if err != nil || snap == nil || snap.CatalogSHA256 != initial.CurrentCatalogSHA256 || snap.Note != "v1" {
		t.Fatalf("Эталон изменился после отказа %+v, %v", snap, err)
	}
}
