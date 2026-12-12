package handler

import (
	"sort"
	"strconv"
	"strings"
	"time"

	"cyberstrike-ai/internal/database"
	"cyberstrike-ai/internal/evidence"
	"cyberstrike-ai/internal/security"
	"github.com/gin-gonic/gin"
)

type reviewEvent struct {
	ID        string         `json:"id"`
	Category  string         `json:"category"` // Категория — tool_execution | hitl_approval | http_evidence | vulnerability
	Timestamp string         `json:"timestamp"`
	Title     string         `json:"title"`
	Status    string         `json:"status"`
	Summary   string         `json:"summary,omitempty"`
	Detail    map[string]any `json:"detail,omitempty"`
}

// ReviewTimeline собирает вызовы инструментов, решения HITL, HTTP-данные и уязвимости одного диалога
// в хронологическом порядке с учётом прав доступа пользователя.
func (h *OperationsHandler) ReviewTimeline(c *gin.Context) {
	session, ok := security.CurrentSession(c)
	if !ok || !security.SessionHasPermission(c, "monitor:read") {
		c.JSON(403, gin.H{"error": "无权查看复盘记录"})
		return
	}
	convID := strings.TrimSpace(c.Query("conversation_id"))
	if convID == "" {
		c.JSON(400, gin.H{"error": "请提供 conversation_id"})
		return
	}
	scope := session.ScopeFor("monitor:read")
	if scope != database.RBACScopeAll && !h.DB.UserCanAccessResource(session.UserID, scope, "conversation", convID) {
		c.JSON(404, gin.H{"error": "会话不存在或无权访问"})
		return
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "100"))
	if limit < 1 || limit > 300 {
		limit = 100
	}

	projID, err := h.DB.GetConversationProjectID(convID)
	if err != nil {
		c.JSON(404, gin.H{"error": "会话不存在或无权访问"})
		return
	}
	c.Header("Cache-Control", "no-store")
	// При ошибке чтения не показываем незавершённую историю как успешно завершённую.
	failRead := func() { c.JSON(500, gin.H{"error": "读取记录失败"}) }
	events := []reviewEvent{}
	summary := map[string]any{
		"tool_executions":       0,
		"running_tools":         0,
		"blocked_tools":         0,
		"failed_tools":          0,
		"hitl_total":            0,
		"hitl_pending":          0,
		"hitl_rejected":         0,
		"http_evidence_count":   0,
		"vulnerabilities_count": 0,
	}

	// 1. Вызовы инструментов
	if rows, err := h.DB.QueryContext(c.Request.Context(), `
		SELECT id, tool_name, status, COALESCE(error,''), start_time, COALESCE(duration_ms,0)
		FROM tool_executions
		WHERE conversation_id = ?
		ORDER BY start_time DESC, id DESC
		LIMIT ?`, convID, limit); err != nil {
		failRead()
		return
	} else {
		defer rows.Close()
		total, running, blocked, failed := 0, 0, 0, 0
		for rows.Next() {
			var id, toolName, status, errMsg string
			var startTime time.Time
			var durationMS int64
			if rows.Scan(&id, &toolName, &status, &errMsg, &startTime, &durationMS) != nil {
				failRead()
				return
			}
			total++
			switch status {
			case "running":
				running++
			case "blocked":
				blocked++
			case "failed":
				failed++
			}
			evSummary := errMsg
			if evSummary == "" && durationMS > 0 {
				evSummary = strconv.FormatInt(durationMS, 10) + " ms"
			}
			events = append(events, reviewEvent{
				ID:        "exec:" + id,
				Category:  "tool_execution",
				Timestamp: startTime.UTC().Format(time.RFC3339Nano),
				Title:     toolName,
				Status:    status,
				Summary:   evSummary,
				Detail:    map[string]any{"execution_id": id, "duration_ms": durationMS},
			})
		}
		if err := rows.Err(); err != nil {
			failRead()
			return
		}
		summary["tool_executions"] = total
		summary["running_tools"] = running
		summary["blocked_tools"] = blocked
		summary["failed_tools"] = failed
	}

	// 2. Согласования HITL
	if rows, err := h.DB.QueryContext(c.Request.Context(), `
		SELECT id, tool_name, mode, status, COALESCE(decision,''), COALESCE(decision_comment,''), COALESCE(decided_by,''), created_at
		FROM hitl_interrupts
		WHERE conversation_id = ?
		ORDER BY created_at DESC, id DESC
		LIMIT ?`, convID, limit); err != nil {
		failRead()
		return
	} else {
		defer rows.Close()
		total, pending, rejected := 0, 0, 0
		for rows.Next() {
			var id, toolName, mode, status, decision, comment, decidedBy string
			var createdAt time.Time
			if rows.Scan(&id, &toolName, &mode, &status, &decision, &comment, &decidedBy, &createdAt) != nil {
				failRead()
				return
			}
			total++
			if status == "pending" {
				pending++
			}
			if decision == "reject" || decision == "deny" || status == "rejected" {
				rejected++
			}
			evSummary := strings.TrimSpace(decision + " " + comment)
			if decidedBy != "" {
				evSummary = strings.TrimSpace(evSummary + " (" + decidedBy + ")")
			}
			events = append(events, reviewEvent{
				ID:        "hitl:" + id,
				Category:  "hitl_approval",
				Timestamp: createdAt.UTC().Format(time.RFC3339Nano),
				Title:     "HITL · " + toolName,
				Status:    status,
				Summary:   evSummary,
				Detail:    map[string]any{"interrupt_id": id, "mode": mode, "decision": decision, "decided_by": decidedBy},
			})
		}
		if err := rows.Err(); err != nil {
			failRead()
			return
		}
		summary["hitl_total"] = total
		summary["hitl_pending"] = pending
		summary["hitl_rejected"] = rejected
	}

	// 3. Сохранённые HTTP-данные
	vis := &evidence.Visibility{
		UserID:           session.UserID,
		AllHTTP:          scope == database.RBACScopeAll,
		OwnConversations: scope == database.RBACScopeOwn,
		ProjectRead:      security.SessionHasPermission(c, "project:read"),
		AllProjects:      session.ScopeFor("project:read") == database.RBACScopeAll,
		OwnProjects:      session.ScopeFor("project:read") == database.RBACScopeOwn,
	}
	{
		countLimit := min(limit, 100)
		evs, err := h.Store.ListFiltered(c.Request.Context(), evidence.ListFilter{Kind: "http", ConversationID: convID}, countLimit, 0, vis)
		if err != nil {
			failRead()
			return
		}
		// Последняя, дополнительная строка служит признаком следующей страницы.
		if len(evs) > countLimit {
			evs = evs[:countLimit]
		}
		count := 0
		for _, r := range evs {
			if !h.visible(c, r) {
				continue
			}
			count++
			mode := ""
			if r.Provenance != nil {
				mode = r.Provenance.CaptureMode
			}
			events = append(events, reviewEvent{
				ID:        "ev:" + r.ID,
				Category:  "http_evidence",
				Timestamp: r.CreatedAt,
				Title:     r.Method + " " + r.URL,
				Status:    strconv.Itoa(r.Status),
				Summary:   r.Source + " · " + mode,
				Detail:    map[string]any{"evidence_id": r.ID, "source": r.Source, "capture_mode": mode, "truncated": r.Truncated},
			})
		}
		summary["http_evidence_count"] = count
	}

	// Используем тот же фильтр доступа, что и в основном списке. Проверка
	// выполняется до применения лимита и не требует второго соединения на строку.
	if security.SessionHasPermission(c, "vulnerability:read") && session.UserID != "" {
		list, err := h.DB.ListVulnerabilitiesForAccess(limit, 0,
			database.VulnerabilityListFilter{ConversationID: convID, SummaryOnly: true},
			database.RBACListAccess{UserID: session.UserID, Scope: session.ScopeFor("vulnerability:read")},
		)
		if err != nil {
			failRead()
			return
		}
		for _, v := range list {
			events = append(events, reviewEvent{
				ID:        "vuln:" + v.ID,
				Category:  "vulnerability",
				Timestamp: v.CreatedAt.UTC().Format(time.RFC3339Nano),
				Title:     v.Title,
				Status:    v.Severity + " / " + v.Status,
				Summary:   v.Target,
				Detail:    map[string]any{"vulnerability_id": v.ID, "severity": v.Severity, "vuln_status": v.Status},
			})
		}
		summary["vulnerabilities_count"] = len(list)
	}

	sort.SliceStable(events, func(i, j int) bool {
		a, _ := time.Parse(time.RFC3339Nano, events[i].Timestamp)
		b, _ := time.Parse(time.RFC3339Nano, events[j].Timestamp)
		return a.After(b)
	})
	if len(events) > limit {
		events = events[:limit]
	}
	summary["total_events"] = len(events)
	// Активная запись может быть старше последней страницы хронологии.
	var active bool
	if err := h.DB.QueryRowContext(c.Request.Context(), `SELECT
        EXISTS(SELECT 1 FROM tool_executions WHERE conversation_id=? AND status='running')
        OR EXISTS(SELECT 1 FROM hitl_interrupts WHERE conversation_id=? AND status='pending')`, convID, convID).Scan(&active); err != nil {
		failRead()
		return
	}
	summary["all_stopped"] = !active

	c.JSON(200, gin.H{
		"conversation_id": convID,
		"project_id":      projID,
		"summary":         summary,
		"events":          events,
	})
}
