package agent_test

import (
	"cyberstrike-ai/internal/agent"
	"cyberstrike-ai/internal/config"
	"cyberstrike-ai/internal/mcp"
	"cyberstrike-ai/internal/mcp/builtin"
	"cyberstrike-ai/internal/websearch"
	"go.uber.org/zap"
	"testing"
)

func TestWebSearchAvailableToAllRuntimeRoleCatalogs(t *testing.T) {
	server := mcp.NewServer(zap.NewNop())
	service := websearch.New(config.WebSearchConfig{Enabled: true})
	service.Register(server)
	a := agent.NewAgent(&config.OpenAIConfig{APIKey: "fixture", BaseURL: "https://example.com/v1", Model: "fixture"}, &config.AgentConfig{MaxIterations: 10}, server, nil, zap.NewNop(), 10)
	// Единый каталог используется одиночным агентом, агентами Pi обоих уровней и при выборе кандидатов для глубокой оценки.
	for _, role := range [][]string{nil, {"nmap"}, {builtin.ToolWebSearch}} {
		found := false
		for _, tool := range a.ToolsForRole(role) {
			if tool.Function.Name == builtin.ToolWebSearch {
				found = true
			}
		}
		if !found {
			t.Fatalf("search unavailable for role %v", role)
		}
	}
	service.Configure(config.WebSearchConfig{})
	service.Register(server)
	if len(a.ToolsForRole(nil)) != 0 {
		t.Fatal("search remained after disabling")
	}
}
