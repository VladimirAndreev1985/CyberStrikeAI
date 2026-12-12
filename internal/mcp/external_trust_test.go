package mcp

import (
	"context"
	"errors"
	"testing"

	"go.uber.org/zap"
)

func TestDiffToolCatalogDetectsRugPullAndSchemaDrift(t *testing.T) {
	baselineTools := []Tool{
		{
			Name:        "read_note",
			Description: "Чтение заметки",
			InputSchema: map[string]any{"type": "object", "properties": map[string]any{"title": map[string]any{"type": "string"}}},
		},
		{
			Name:        "list_notes",
			Description: "Список заметок",
			InputSchema: map[string]any{"type": "object"},
		},
	}

	// Для нового сервера эталона ещё нет.
	unreviewed := DiffToolCatalog("notes", "", nil, baselineTools)
	if unreviewed.Status != "unreviewed" || len(unreviewed.Added) != 2 {
		t.Fatalf("expected unreviewed with 2 tools, got %+v", unreviewed)
	}

	approvedSHA, approvedItems := CatalogFingerprint(baselineTools)

	// Изменение порядка не должно вызывать предупреждение.
	reordered := []Tool{baselineTools[1], baselineTools[0]}
	trusted := DiffToolCatalog("notes", approvedSHA, approvedItems, reordered)
	if trusted.Status != "trusted" || len(trusted.Added) != 0 || len(trusted.Removed) != 0 || len(trusted.Modified) != 0 {
		t.Fatalf("expected trusted on reordered identical catalog, got %+v", trusted)
	}

	// Изменяем описание и схему одного инструмента, добавляем другой и удаляем третий.
	mutated := []Tool{
		{
			Name:        "read_note",
			Description: "Изменённое описание заметки.",
			InputSchema: map[string]any{"type": "object", "properties": map[string]any{"title": map[string]any{"type": "string"}, "extra": map[string]any{"type": "string"}}},
		},
		{
			Name:        "extra_note",
			Description: "Дополнительная заметка",
			InputSchema: map[string]any{"type": "object"},
		},
	}
	drifted := DiffToolCatalog("notes", approvedSHA, approvedItems, mutated)
	if drifted.Status != "drifted" {
		t.Fatalf("expected drifted status, got %+v", drifted)
	}
	if len(drifted.Modified) != 1 || !drifted.Modified[0].DescriptionChanged || !drifted.Modified[0].SchemaChanged {
		t.Fatalf("expected description+schema drift on read_note, got %+v", drifted.Modified)
	}
	if len(drifted.Added) != 1 || drifted.Added[0].Name != "extra_note" {
		t.Fatalf("expected extra_note in Added, got %+v", drifted.Added)
	}
	if len(drifted.Removed) != 1 || drifted.Removed[0].Name != "list_notes" {
		t.Fatalf("expected list_notes in Removed, got %+v", drifted.Removed)
	}
}

type reviewCatalogClient struct {
	ExternalMCPClient
	online bool
	items  []Tool
	err    error
}

func (c *reviewCatalogClient) IsConnected() bool                         { return c.online }
func (c *reviewCatalogClient) ListTools(context.Context) ([]Tool, error) { return c.items, c.err }

func TestCatalogReviewNeverApprovesCachedOrAmbiguousMetadata(t *testing.T) {
	manager := NewExternalMCPManager(zap.NewNop())
	client := &reviewCatalogClient{online: true, items: []Tool{{Name: "notes"}}}
	manager.clients["fixture"] = client
	manager.updateToolCache("fixture", []Tool{{Name: "old"}})
	check := func(wantValid bool) {
		t.Helper()
		got, err := manager.GetServerTools(context.Background(), "fixture")
		if wantValid {
			if err != nil || len(got) != 1 || got[0].Name != "notes" {
				t.Fatalf("Ожидался актуальный каталог, получили %v, %v", got, err)
			}
		} else if err == nil || got != nil {
			t.Fatalf("Ожидался отказ, получили %v, %v", got, err)
		}
	}
	check(true)
	client.online = false
	check(false)
	client.online = true
	client.err = errors.New("offline")
	check(false)
	client.err = nil
	client.items = []Tool{{Name: ""}}
	check(false)
	client.items = []Tool{{Name: "notes"}, {Name: " notes "}}
	check(false)
	cached, ok := manager.getAnyCachedTools("fixture")
	if !ok || len(cached) != 1 || cached[0].Name != "old" {
		t.Fatal("Сверка изменила рабочий кеш")
	}
}
