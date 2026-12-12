package mcp

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
)

// ToolFingerprint хранит контрольные суммы описания и схемы параметров инструмента MCP.
type ToolFingerprint struct {
	Name              string `json:"name"`
	Description       string `json:"description,omitempty"`
	DescriptionSHA256 string `json:"description_sha256"`
	SchemaSHA256      string `json:"schema_sha256"`
	CombinedSHA256    string `json:"combined_sha256"`
}

// ToolChangeDiff показывает различия между сохранённым и текущим определениями инструмента.
type ToolChangeDiff struct {
	Name               string `json:"name"`
	DescriptionChanged bool   `json:"description_changed"`
	SchemaChanged      bool   `json:"schema_changed"`
	OldSHA256          string `json:"old_sha256"`
	NewSHA256          string `json:"new_sha256"`
	OldDescription     string `json:"old_description,omitempty"`
	NewDescription     string `json:"new_description,omitempty"`
}

// ExternalMCPTrustDiff содержит результат сравнения каталога одного сервера с эталоном.
type ExternalMCPTrustDiff struct {
	ServerName            string            `json:"server_name"`
	Status                string            `json:"status"` // Статус сравнения — unreviewed, trusted или drifted.
	CurrentCatalogSHA256  string            `json:"current_catalog_sha256"`
	ApprovedCatalogSHA256 string            `json:"approved_catalog_sha256,omitempty"`
	ApprovedBy            string            `json:"approved_by,omitempty"`
	ApprovedAt            string            `json:"approved_at,omitempty"`
	ToolCount             int               `json:"tool_count"`
	Added                 []ToolFingerprint `json:"added,omitempty"`
	Removed               []ToolFingerprint `json:"removed,omitempty"`
	Modified              []ToolChangeDiff  `json:"modified,omitempty"`
	Tools                 []ToolFingerprint `json:"tools,omitempty"`
}

func sha256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// FingerprintTool вычисляет контрольные суммы SHA-256 для одного инструмента.
func FingerprintTool(t Tool) ToolFingerprint {
	name := strings.TrimSpace(t.Name)
	desc := strings.TrimSpace(t.Description)
	descHash := sha256Hex([]byte(desc))
	schemaBytes := []byte("{}")
	if t.InputSchema != nil {
		if encoded, err := json.Marshal(t.InputSchema); err == nil {
			schemaBytes = encoded
		}
	}
	schemaHash := sha256Hex(schemaBytes)
	combined := sha256Hex([]byte(name + "\x00" + descHash + "\x00" + schemaHash))
	return ToolFingerprint{
		Name:              name,
		Description:       desc,
		DescriptionSHA256: descHash,
		SchemaSHA256:      schemaHash,
		CombinedSHA256:    combined,
	}
}

// CatalogFingerprint сортирует инструменты по имени, чтобы перестановка не меняла результат.
func CatalogFingerprint(tools []Tool) (string, []ToolFingerprint) {
	items := make([]ToolFingerprint, 0, len(tools))
	for _, t := range tools {
		items = append(items, FingerprintTool(t))
	}
	sort.Slice(items, func(i, j int) bool {
		return items[i].Name < items[j].Name
	})
	var b strings.Builder
	for _, item := range items {
		b.WriteString(item.Name)
		b.WriteByte('=')
		b.WriteString(item.CombinedSHA256)
		b.WriteByte('\n')
	}
	return sha256Hex([]byte(b.String())), items
}

// DiffToolCatalog сравнивает текущий каталог с сохранённым эталоном.
func DiffToolCatalog(serverName string, approvedCatalogSHA string, approved []ToolFingerprint, currentTools []Tool) ExternalMCPTrustDiff {
	curSHA, curItems := CatalogFingerprint(currentTools)
	diff := ExternalMCPTrustDiff{
		ServerName:            serverName,
		CurrentCatalogSHA256:  curSHA,
		ApprovedCatalogSHA256: approvedCatalogSHA,
		ToolCount:             len(curItems),
		Tools:                 curItems,
	}
	if strings.TrimSpace(approvedCatalogSHA) == "" {
		diff.Status = "unreviewed"
		diff.Added = curItems
		return diff
	}
	approvedMap := make(map[string]ToolFingerprint, len(approved))
	for _, a := range approved {
		approvedMap[a.Name] = a
	}
	currentMap := make(map[string]ToolFingerprint, len(curItems))
	for _, c := range curItems {
		currentMap[c.Name] = c
	}
	for _, c := range curItems {
		old, existed := approvedMap[c.Name]
		if !existed {
			diff.Added = append(diff.Added, c)
			continue
		}
		if old.CombinedSHA256 != c.CombinedSHA256 {
			diff.Modified = append(diff.Modified, ToolChangeDiff{
				Name:               c.Name,
				DescriptionChanged: old.DescriptionSHA256 != c.DescriptionSHA256,
				SchemaChanged:      old.SchemaSHA256 != c.SchemaSHA256,
				OldSHA256:          old.CombinedSHA256,
				NewSHA256:          c.CombinedSHA256,
				OldDescription:     old.Description,
				NewDescription:     c.Description,
			})
		}
	}
	for _, old := range approved {
		if _, exists := currentMap[old.Name]; !exists {
			diff.Removed = append(diff.Removed, old)
		}
	}
	sort.Slice(diff.Removed, func(i, j int) bool { return diff.Removed[i].Name < diff.Removed[j].Name })
	if len(diff.Added) == 0 && len(diff.Removed) == 0 && len(diff.Modified) == 0 && approvedCatalogSHA == curSHA {
		diff.Status = "trusted"
	} else {
		diff.Status = "drifted"
	}
	return diff
}

// GetServerTools проверяет текущий каталог уже подключённого сервера. Для сверки нельзя
// подменять недоступный каталог копией из кеша или обновлять рабочий кеш инструментов.
func (m *ExternalMCPManager) GetServerTools(ctx context.Context, name string) ([]Tool, error) {
	if m == nil {
		return nil, fmt.Errorf("служба внешних MCP недоступна")
	}
	client, ok := m.GetClient(name)
	if !ok || client == nil || !client.IsConnected() {
		return nil, fmt.Errorf("нет соединения с сервером MCP")
	}
	tools, err := client.ListTools(ctx)
	if err != nil {
		return nil, err
	}
	seen := make(map[string]bool, len(tools))
	for _, tool := range tools {
		key := strings.TrimSpace(tool.Name)
		if key == "" || seen[key] {
			return nil, fmt.Errorf("пустое или повторяющееся имя инструмента MCP")
		}
		seen[key] = true
		if _, err := json.Marshal(tool.InputSchema); err != nil {
			return nil, fmt.Errorf("некорректная схема параметров инструмента MCP")
		}
	}
	return tools, nil
}
