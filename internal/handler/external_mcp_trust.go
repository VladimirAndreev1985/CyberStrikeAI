package handler

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"cyberstrike-ai/internal/config"
	"cyberstrike-ai/internal/database"
	"cyberstrike-ai/internal/mcp"
	"cyberstrike-ai/internal/sandbox"
	"cyberstrike-ai/internal/security"
	"github.com/gin-gonic/gin"
)

// Для сверки нужны только названия серверов и определения инструментов.
type externalToolCatalog interface {
	GetConfigs() map[string]config.ExternalMCPServerConfig
	GetServerTools(context.Context, string) ([]mcp.Tool, error)
}

func canReviewCatalog(c *gin.Context, permission string) bool {
	session, ok := security.CurrentSession(c)
	return ok && session.Permissions[permission] && session.ScopeFor(permission) == database.RBACScopeAll
}

// Эталон хранит описание и контрольные суммы. Он не даёт разрешения на вызов инструмента.
func (h *OperationsHandler) currentCatalog(c *gin.Context) (string, []mcp.Tool, bool) {
	c.Header("Cache-Control", "no-store")
	if !canReviewCatalog(c, "mcp:read") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Нет доступа к каталогу внешних MCP."})
		return "", nil, false
	}
	name := strings.TrimSpace(c.Param("name"))
	if h.catalog == nil || h.DB == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Проверка внешних MCP недоступна."})
		return "", nil, false
	}
	if _, ok := h.catalog.GetConfigs()[name]; !ok || name == "" {
		c.JSON(http.StatusNotFound, gin.H{"error": "Сервер MCP не найден."})
		return "", nil, false
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()
	tools, err := h.catalog.GetServerTools(ctx, name)
	if err != nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Не удалось получить текущий каталог инструментов MCP."})
		return "", nil, false
	}
	return name, tools, true
}

func (h *OperationsHandler) GetExternalMCPTrust(c *gin.Context) {
	name, tools, ok := h.currentCatalog(c)
	if !ok {
		return
	}
	snap, err := h.DB.GetExternalMCPTrustSnapshot(name)
	var approved []mcp.ToolFingerprint
	if err != nil || (snap != nil && json.Unmarshal([]byte(snap.ToolsJSON), &approved) != nil) {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Не удалось прочитать эталон каталога MCP."})
		return
	}
	if snap == nil {
		c.JSON(http.StatusOK, mcp.DiffToolCatalog(name, "", nil, tools))
		return
	}
	diff := mcp.DiffToolCatalog(name, snap.CatalogSHA256, approved, tools)
	diff.ApprovedBy, diff.ApprovedAt = snap.ApprovedBy, snap.ApprovedAt.UTC().Format(time.RFC3339)
	c.JSON(http.StatusOK, diff)
}

func (h *OperationsHandler) ApproveExternalMCPTrust(c *gin.Context) {
	if !canReviewCatalog(c, "mcp:write") || !canReviewCatalog(c, "mcp:read") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Нет прав для сохранения эталона MCP."})
		return
	}
	var req struct {
		Note        string `json:"note"`
		ExpectedSHA string `json:"current_catalog_sha256"`
	}
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Проверьте формат запроса."})
		return
	}
	name, tools, ok := h.currentCatalog(c)
	if !ok {
		return
	}
	hash, items := mcp.CatalogFingerprint(tools)
	if req.ExpectedSHA != "" && hash != req.ExpectedSHA {
		c.JSON(http.StatusConflict, gin.H{"error": "Каталог MCP изменился. Проверьте его повторно."})
		return
	}
	session, _ := security.CurrentSession(c)
	by := strings.TrimSpace(session.Username)
	if by == "" {
		by = session.UserID
	}
	now := time.Now().UTC()
	raw, err := json.Marshal(items)
	if err != nil || h.DB.SaveExternalMCPTrustSnapshot(database.ExternalMCPTrustSnapshot{
		ServerName: name, CatalogSHA256: hash, ToolsJSON: string(raw), ApprovedBy: by, ApprovedAt: now, Note: req.Note,
	}) != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Не удалось сохранить эталон каталога MCP."})
		return
	}
	if h.Config != nil && h.Config.audit != nil {
		h.Config.audit.RecordOK(c, "mcp", "approve_external_mcp_trust", "Сохранён эталон каталога MCP", "external_mcp", name,
			gin.H{"catalog_sha256": hash, "tool_count": len(items)})
	}
	diff := mcp.DiffToolCatalog(name, hash, items, tools)
	diff.ApprovedBy, diff.ApprovedAt = by, now.Format(time.RFC3339)
	c.JSON(http.StatusOK, diff)
}

type catalogSummary struct {
	Configured     int      `json:"configured"`
	Trusted        int      `json:"trusted"`
	Unreviewed     int      `json:"unreviewed"`
	Drifted        int      `json:"drifted"`
	DriftedServers []string `json:"drifted_servers"`
	Unavailable    []string `json:"unavailable_servers"`
}

func (h *OperationsHandler) catalogHealth(ctx context.Context) (catalogSummary, error) {
	out := catalogSummary{DriftedServers: []string{}, Unavailable: []string{}}
	if h.catalog == nil {
		return out, nil
	}
	snaps, err := h.DB.ListExternalMCPTrustSnapshots()
	if err != nil {
		return out, err
	}
	cfgs := h.catalog.GetConfigs()
	out.Configured = len(cfgs)
	for name := range cfgs {
		if ctx.Err() != nil {
			out.Unavailable = append(out.Unavailable, name)
			continue
		}
		tools, err := h.catalog.GetServerTools(ctx, name)
		snap := snaps[name]
		var approved []mcp.ToolFingerprint
		switch {
		case err != nil:
			out.Unavailable = append(out.Unavailable, name)
		case snap == nil:
			out.Unreviewed++
		case json.Unmarshal([]byte(snap.ToolsJSON), &approved) != nil:
			out.Unavailable = append(out.Unavailable, name)
		case mcp.DiffToolCatalog(name, snap.CatalogSHA256, approved, tools).Status == "trusted":
			out.Trusted++
		default:
			out.Drifted++
			out.DriftedServers = append(out.DriftedServers, name)
		}
	}
	sort.Strings(out.DriftedServers)
	sort.Strings(out.Unavailable)
	return out, nil
}

// Health показывает состояние сохранённых настроек, не применяя изменения из формы.
func (h *OperationsHandler) Health(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	if !security.SessionHasPermission(c, "config:read") {
		c.JSON(http.StatusForbidden, gin.H{"error": "Нет доступа к настройкам."})
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()
	h.Config.mu.RLock()
	cfg := h.Config.config
	dbPath := strings.TrimSpace(cfg.Database.Path)
	promptGuard := cfg.MultiAgent.Runtime.PromptGuardToolResultsEnabled()
	h.Config.mu.RUnlock()
	if dbPath == "" {
		dbPath = "data/conversations.db"
	}
	_, keyErr := os.Stat(filepath.Join(filepath.Dir(dbPath), "secret.key"))
	ops := h.Store.Config()
	status := sandbox.Default().Status(ctx)
	result := gin.H{
		"backup_posture": gin.H{
			"encrypted_export_required": true, "secret_key_excluded": true,
			"external_secret_key": strings.TrimSpace(os.Getenv("CSAI_SECRET_KEY")) != "", "local_secret_key_present": keyErr == nil,
		},
		"sandbox":    gin.H{"enabled": ops.Sandbox.Enabled, "available": status["available"], "network_mode": ops.Sandbox.Network},
		"checked_at": time.Now().UTC().Format(time.RFC3339),
		"switches": gin.H{
			"fetch_enabled": ops.FetchEnabled, "http_enabled": ops.HTTPEnabled, "allow_private_http": ops.AllowPrivateHTTP,
			"sandbox_enabled": ops.Sandbox.Enabled, "prompt_guard_tool_result": promptGuard,
			"script_review": ops.ScriptReview, "record_http": ops.RecordHTTP, "record_llm": ops.RecordLLM,
		},
	}
	if canReviewCatalog(c, "mcp:read") {
		summary, err := h.catalogHealth(ctx)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Не удалось получить эталоны каталогов MCP."})
			return
		}
		result["external_mcp_trust"] = summary
	}
	c.JSON(http.StatusOK, result)
}
