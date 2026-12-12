package handler

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"cyberstrike-ai/internal/database"
	"cyberstrike-ai/internal/security"
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

func TestOperationsProjectScopeStopsRequestBeforeSend(t *testing.T) {
	db, err := database.NewDB(filepath.Join(t.TempDir(), "scope.db"), zap.NewNop())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	p, err := db.CreateProject(&database.Project{
		Name:      "Проверка границ",
		ScopeJSON: `{"strict_targets":true,"targets":["docs.example.org"],"exclude":["internal.docs.example.org"]}`,
	})
	if err != nil {
		t.Fatal(err)
	}
	conv, err := db.CreateConversation("Обсуждение", database.ConversationCreateMeta{ProjectID: p.ID})
	if err != nil {
		t.Fatal(err)
	}
	// Сетевой клиент не создаём. Запрос должен завершиться до вызова транспорта.
	h := &OperationsHandler{DB: db}
	for _, tc := range []struct{ field, id, url, reason string }{
		{"project_id", p.ID, "https://internal.docs.example.org", "исключён"},
		{"conversation_id", conv.ID, "https://different.example.org", "списке разрешённых адресов"},
	} {
		t.Run(tc.field, func(t *testing.T) {
			body, err := json.Marshal(map[string]string{tc.field: tc.id, "method": "GET", "url": tc.url})
			if err != nil {
				t.Fatal(err)
			}
			w := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(w)
			c.Set(security.ContextSessionKey, security.Session{
				UserID: "test", Scope: database.RBACScopeAll,
				Permissions: map[string]bool{"project:read": true, "chat:read": true},
			})
			c.Request = httptest.NewRequest(http.MethodPost, "/api/evidence/request", strings.NewReader(string(body)))
			c.Request.Header.Set("Content-Type", "application/json")
			h.Send(c)
			if w.Code != http.StatusForbidden || !strings.Contains(w.Body.String(), tc.reason) {
				t.Fatalf("Ожидался запрет до отправки, получено %d %s", w.Code, w.Body.String())
			}
		})
	}
}
