package app

import (
	"context"
	"errors"
	"path/filepath"
	"testing"

	"cyberstrike-ai/internal/authctx"
	"cyberstrike-ai/internal/database"
	"cyberstrike-ai/internal/mcp"
	"cyberstrike-ai/internal/project"
	"go.uber.org/zap"
)

func TestMCPProjectScopeAppliesBeforeInvocation(t *testing.T) {
	db, err := database.NewDB(filepath.Join(t.TempDir(), "scope.db"), zap.NewNop())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	p, err := db.CreateProject(&database.Project{
		Name: "Документы", ScopeJSON: `{"exclude":["private.example.org"]}`,
	})
	if err != nil {
		t.Fatal(err)
	}
	conv, err := db.CreateConversation("Черновик", database.ConversationCreateMeta{ProjectID: p.ID})
	if err != nil {
		t.Fatal(err)
	}
	authorize := mcpToolAuthorizer(db)
	principal := authctx.NewPrincipal("test", "test", database.RBACScopeAll, map[string]bool{})
	base := authctx.WithPrincipal(context.Background(), principal)
	missing := mcp.WithMCPProjectID(authctx.WithPrincipal(context.Background(), authctx.NewPrincipal(
		"test", "test", database.RBACScopeAll, map[string]bool{"agent:local-execute": true},
	)), "missing")
	if err := authorize(missing, "policy_fixture", nil); err == nil {
		t.Fatal("Если правила проекта недоступны, действие должно быть отклонено")
	}
	for _, ctx := range []context.Context{mcp.WithMCPConversationID(base, conv.ID), mcp.WithMCPProjectID(base, p.ID)} {
		var violation *project.ScopeViolation
		err = authorize(ctx, "policy_fixture", map[string]any{"url": "https://private.example.org"})
		if !errors.As(err, &violation) || violation.Kind != "excluded" {
			t.Fatalf("Ожидался запрет по правилам проекта, получено %v", err)
		}
		if err := authorize(ctx, "policy_fixture", map[string]any{"url": "https://docs.example.org"}); err == nil || errors.As(err, &violation) {
			t.Fatalf("Проверка области проекта не должна подменять проверку прав, получено %v", err)
		}
	}
}

func TestExternalMCPProjectScope(t *testing.T) {
	db, err := database.NewDB(filepath.Join(t.TempDir(), "scope.db"), zap.NewNop())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	p, err := db.CreateProject(&database.Project{
		Name: "Справка", ScopeJSON: `{"targets":["docs.example.org"],"exclude":["drafts.docs.example.org"],"strict_targets":true}`,
	})
	if err != nil {
		t.Fatal(err)
	}
	conv, err := db.CreateConversation("Черновик", database.ConversationCreateMeta{ProjectID: p.ID})
	if err != nil {
		t.Fatal(err)
	}
	base := authctx.WithPrincipal(context.Background(), authctx.NewPrincipal(
		"test", "test", database.RBACScopeAll, map[string]bool{"mcp:external:execute": true},
	))
	authorize := externalMCPToolAuthorizer(db)
	// Префикс project_ освобождает от проверки только встроенные инструменты.
	const tool = "project_docs::preview"
	for _, ctx := range []context.Context{mcp.WithMCPConversationID(base, conv.ID), mcp.WithMCPProjectID(base, p.ID)} {
		if err := authorize(ctx, tool, map[string]any{"url": "https://docs.example.org/"}); err != nil {
			t.Fatalf("Разрешённый адрес отклонён: %v", err)
		}
		for url, kind := range map[string]string{
			"https://drafts.docs.example.org/": "excluded",
			"https://other.example.net/":       "outside_allowlist",
		} {
			var violation *project.ScopeViolation
			err := authorize(ctx, tool, map[string]any{"url": url})
			if !errors.As(err, &violation) || violation.Kind != kind {
				t.Errorf("Для %s ожидался отказ %s, получено %v", url, kind, err)
			}
		}
	}
	for _, ctx := range []context.Context{mcp.WithMCPConversationID(base, "missing"), mcp.WithMCPProjectID(base, "missing")} {
		if err := authorize(ctx, tool, nil); err == nil {
			t.Error("Вызов разрешён при недоступных правилах проекта или привязке диалога")
		}
	}
	unbound, err := db.CreateConversation("Без проекта", database.ConversationCreateMeta{})
	if err != nil {
		t.Fatal(err)
	}
	if err := authorize(mcp.WithMCPConversationID(base, unbound.ID), tool, nil); err != nil {
		t.Fatalf("Для существующего диалога без проекта достаточно прав пользователя: %v", err)
	}
}
