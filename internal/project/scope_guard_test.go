package project

import (
	"context"
	"strings"
	"testing"
)

func TestTargetScopeGuardDefaultBlacklistAllowsOtherTargets(t *testing.T) {
	scopeJSON := `{
		"targets": ["https://app.example.com"],
		"exclude": ["pay.example.com", "*.staging.example.com", "10.42.0.0/16"],
		"constraints": [
			{"kind": "deny", "text": "Исключить 192.168.99.88 и sso.example.com", "origin": "human"}
		]
	}`
	g := BuildTargetScopeGuardFromScopeJSON(scopeJSON)
	if g.StrictTargetsEnabled() {
		t.Fatal("strict_targets should be disabled by default")
	}

	for _, blocked := range []string{
		"https://pay.example.com/checkout",
		"https://api.pay.example.com/v1",
		"https://node1.staging.example.com/health",
		"http://10.42.7.9:8080/admin",
		"Страница http://192.168.99.88/status",
		"https://sso.example.com/login",
		"https%3A%2F%2Fpay.example.com%2Fsecret",
	} {
		v := g.CheckText(blocked)
		if v == nil || v.Kind != "excluded" {
			t.Fatalf("expected excluded violation for %q, got %+v", blocked, v)
		}
	}

	for _, allowed := range []string{
		"https://app.example.com/api",
		"https://other.partner.test/public",
		"Ссылка https://198.51.100.10/health",
	} {
		if v := g.CheckText(allowed); v != nil {
			t.Fatalf("expected %q to be allowed when strict_targets is off, got %+v", allowed, v)
		}
	}
}

func TestTargetScopeGuardStrictTargetsModeAndFilenameSafety(t *testing.T) {
	scopeJSON := `{
		"targets": ["https://app.example.com", "198.51.100.0/24"],
		"exclude": ["admin.app.example.com"],
		"strict_targets": true
	}`
	g := BuildTargetScopeGuardFromScopeJSON(scopeJSON)
	if !g.StrictTargetsEnabled() {
		t.Fatal("expected strict_targets to be enabled")
	}

	// Явное исключение важнее разрешения для родительского домена.
	if v := g.CheckText("https://admin.app.example.com/panel"); v == nil || v.Kind != "excluded" {
		t.Fatalf("expected excluded violation for subdomain in exclude, got %+v", v)
	}

	// Имена локальных файлов и номера версий не должны считаться адресами.
	for _, allowed := range []string{
		"client.py https://app.example.com/api report.md",
		"Tool/v1.2.3.4 https://api.app.example.com/v1/items",
		"198.51.100.42 /tmp/summary.txt",
		"./config.yaml /etc/hosts.allow",
	} {
		if v := g.CheckText(allowed); v != nil {
			t.Fatalf("unexpected strict_targets false positive for %q: %+v", allowed, v)
		}
	}

	// Адреса за пределами списка должны быть отклонены.
	for _, blocked := range []string{
		"https://evil.other.com/api",
		"Ссылка http://203.0.113.5/test",
		"Узел other.corp.net",
	} {
		v := g.CheckText(blocked)
		if v == nil || v.Kind != "outside_allowlist" {
			t.Fatalf("expected outside_allowlist violation for %q, got %+v", blocked, v)
		}
		if !strings.Contains(v.Error(), "списке разрешённых адресов") {
			t.Fatalf("unexpected error message: %q", v.Error())
		}
	}

	// При чтении справочных сведений продолжают действовать исключения.
	if v := g.CheckValueWithMode(map[string]any{"url": "https://docs.example.org/reference"}, ScopeToolPolicy("web_fetch")); v != nil {
		t.Fatalf("справочная страница должна проходить проверку исключений: %+v", v)
	}
	if v := g.CheckValueWithMode(map[string]any{"url": "https://admin.app.example.com/"}, ScopeToolPolicy("web_fetch")); v == nil || v.Kind != "excluded" {
		t.Fatalf("для справочных материалов должны действовать исключения: %+v", v)
	}
	if ScopeToolPolicy("record_vulnerability") != ScopeCheckSkip || ScopeToolPolicy("read_file") != ScopeCheckSkip {
		t.Fatal("для метаданных и чтения локальных файлов ожидался ScopeCheckSkip")
	}
	if ScopeToolPolicy("execute") != ScopeCheckFull || ScopeToolPolicy("http_request") != ScopeCheckFull {
		t.Fatal("для execute и http_request ожидался ScopeCheckFull")
	}
}

func TestEvaluateProjectScopeNilDBNoop(t *testing.T) {
	if err := EvaluateProjectScope(nil, context.Background(), "p1", "c1", "http_request", map[string]any{"url": "https://example.com"}); err != nil {
		t.Fatalf("nil db should be a no-op, got %v", err)
	}
}
