package project

import (
	"context"
	"encoding/json"
	"fmt"
	"net/netip"
	"net/url"
	"regexp"
	"strings"

	"cyberstrike-ai/internal/database"
	"cyberstrike-ai/internal/surfaceingest"
)

// ScopeCheckMode задаёт правила проверки адресов для конкретной операции.
type ScopeCheckMode int

const (
	// ScopeCheckFull учитывает исключения и, в строгом режиме, список разрешённых адресов.
	ScopeCheckFull ScopeCheckMode = iota
	// ScopeCheckExcludeOnly проверяет исключения при обращении к справочным материалам.
	ScopeCheckExcludeOnly
	// ScopeCheckSkip предназначен для локальной работы с записями и файлами.
	ScopeCheckSkip
)

// ScopeViolation объясняет, какое ограничение остановило действие до его выполнения.
type ScopeViolation struct {
	Kind    string `json:"kind"` // Причина отказа — excluded или outside_allowlist.
	Matched string `json:"matched"`
	Rule    string `json:"rule"`
}

func (v *ScopeViolation) Error() string {
	if v == nil {
		return ""
	}
	if v.Kind == "outside_allowlist" {
		return fmt.Sprintf("Действие заблокировано. Адрес %q отсутствует в списке разрешённых адресов проекта (targets).", v.Matched)
	}
	return fmt.Sprintf("Действие заблокировано. Адрес %q исключён из области проекта (%s).", v.Matched, v.Rule)
}

type hostRuleSet struct {
	domains []string
	ips     map[string]bool
	cidrs   []netip.Prefix
	seenDom map[string]bool
	seenNet map[string]bool
}

func newHostRuleSet() hostRuleSet {
	return hostRuleSet{
		ips:     map[string]bool{},
		seenDom: map[string]bool{},
		seenNet: map[string]bool{},
	}
}

func (s *hostRuleSet) empty() bool {
	return len(s.domains) == 0 && len(s.ips) == 0 && len(s.cidrs) == 0
}

func (s *hostRuleSet) addDomain(d string) {
	d = strings.TrimPrefix(strings.TrimSuffix(strings.ToLower(strings.TrimSpace(d)), "."), "*.")
	if d == "" || s.seenDom[d] {
		return
	}
	s.seenDom[d] = true
	s.domains = append(s.domains, d)
}

func (s *hostRuleSet) addIP(raw string) {
	if addr, err := netip.ParseAddr(strings.TrimSpace(raw)); err == nil {
		s.ips[addr.Unmap().String()] = true
	}
}

func (s *hostRuleSet) addCIDR(raw string) {
	if pfx, err := netip.ParsePrefix(strings.TrimSpace(raw)); err == nil {
		masked := pfx.Masked()
		norm := masked.String()
		if !s.seenNet[norm] {
			s.seenNet[norm] = true
			s.cidrs = append(s.cidrs, masked)
		}
	}
}

func (s *hostRuleSet) addText(raw string) {
	if strings.TrimSpace(raw) == "" {
		return
	}
	for _, m := range scopeCIDRRe.FindAllString(raw, 64) {
		s.addCIDR(m)
	}
	for _, m := range scopeWildcardRe.FindAllStringSubmatch(raw, 64) {
		if len(m) == 2 {
			s.addDomain(m[1])
		}
	}
	for _, hit := range surfaceingest.ExtractDeclaredTargets(raw) {
		if hit.Domain != "" {
			s.addDomain(hit.Domain)
		}
		if hit.IP != "" {
			s.addIP(hit.IP)
		}
	}
}

func (s *hostRuleSet) addSeed(seed surfaceingest.ScopeSeed) {
	if seed.Domain != "" {
		s.addDomain(seed.Domain)
	}
	if seed.Host != "" {
		if _, err := netip.ParseAddr(seed.Host); err == nil {
			s.addIP(seed.Host)
		} else {
			s.addDomain(seed.Host)
		}
	}
	if seed.IP != "" {
		s.addIP(seed.IP)
	}
}

func (s *hostRuleSet) match(candidate string) (matched string, rule string, ok bool) {
	if s.empty() {
		return "", "", false
	}
	c := normalizeCandidateHost(candidate)
	if c == "" {
		return "", "", false
	}
	if addr, err := netip.ParseAddr(c); err == nil {
		unmapped := addr.Unmap()
		if s.ips[unmapped.String()] {
			return unmapped.String(), "ip:" + unmapped.String(), true
		}
		for _, pfx := range s.cidrs {
			if pfx.Contains(unmapped) {
				return unmapped.String(), "cidr:" + pfx.String(), true
			}
		}
		return "", "", false
	}
	for _, dom := range s.domains {
		if c == dom || strings.HasSuffix(c, "."+dom) {
			return c, "domain:" + dom, true
		}
	}
	return "", "", false
}

// TargetScopeGuard проверяет границы проекта или задачи.
// Исключения имеют приоритет. Строгий режим требует непустого списка разрешённых адресов.
type TargetScopeGuard struct {
	exclude       hostRuleSet
	allow         hostRuleSet
	strictTargets bool
}

var (
	scopeCIDRRe     = regexp.MustCompile(`\b((?:\d{1,3}\.){3}\d{1,3}/\d{1,2}|[0-9a-fA-F:]+/\d{1,3})\b`)
	scopeWildcardRe = regexp.MustCompile(`(?i)\*\.((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,24})`)
	scopeURLRe      = regexp.MustCompile(`(?i)\b(?:https?|wss?|ftp|ssh|tcp|udp)://[^\s"'<>\])]+`)
	scopeIPRe       = regexp.MustCompile(`\b(?:\d{1,3}\.){3}\d{1,3}\b`)
	scopeHostRe     = regexp.MustCompile(`(?i)\b((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})\b`)
)

// nonHostExtensions помогает отличить распространённые имена файлов от адресов узлов.
var nonHostExtensions = map[string]bool{
	"py": true, "js": true, "mjs": true, "cjs": true, "ts": true, "tsx": true, "jsx": true,
	"go": true, "rb": true, "pl": true, "php": true, "sh": true, "bash": true, "zsh": true,
	"ps1": true, "bat": true, "cmd": true, "yaml": true, "yml": true, "json": true, "jsonl": true,
	"toml": true, "ini": true, "cfg": true, "conf": true, "xml": true, "html": true, "htm": true,
	"css": true, "scss": true, "md": true, "txt": true, "log": true, "csv": true, "tsv": true,
	"sql": true, "db": true, "sqlite": true, "bin": true, "exe": true, "dll": true, "so": true,
	"dylib": true, "jar": true, "war": true, "class": true, "java": true, "c": true, "h": true,
	"cpp": true, "hpp": true, "rs": true, "zip": true, "tar": true, "gz": true, "tgz": true,
	"bz2": true, "xz": true, "7z": true, "rar": true, "pdf": true, "doc": true, "docx": true,
	"xls": true, "xlsx": true, "ppt": true, "pptx": true, "png": true, "jpg": true, "jpeg": true,
	"gif": true, "svg": true, "webp": true, "ico": true, "pem": true, "crt": true, "cer": true,
	"key": true, "pub": true, "p12": true, "pfx": true, "pcap": true, "pcapng": true, "har": true,
	"http": true, "req": true, "resp": true, "out": true, "err": true, "tmp": true, "bak": true,
	"orig": true, "lock": true, "env": true, "example": true, "sample": true, "dist": true,
	"min": true, "map": true, "wasm": true, "pyc": true, "whl": true, "deb": true, "rpm": true,
	"apk": true, "ipa": true, "dmg": true, "iso": true, "img": true, "enc": true, "local": true,
}

func NewTargetScopeGuard() *TargetScopeGuard {
	return &TargetScopeGuard{
		exclude: newHostRuleSet(),
		allow:   newHostRuleSet(),
	}
}

// BuildTargetScopeGuardFromScopeJSON читает правила из поля scope_json проекта.
func BuildTargetScopeGuardFromScopeJSON(scopeJSON string) *TargetScopeGuard {
	g := NewTargetScopeGuard()
	raw := strings.TrimSpace(scopeJSON)
	if raw == "" {
		return g
	}
	var payload projectScopePayload
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		// В текстовых заметках без JSON учитываем явно указанные исключения.
		for _, seed := range surfaceingest.ExcludedTargets("", raw) {
			g.exclude.addSeed(seed)
		}
		return g
	}
	for _, ex := range payload.Exclude {
		g.exclude.addText(ex)
	}
	for _, target := range payload.Targets {
		g.allow.addText(target)
	}
	for _, c := range payload.Constraints {
		if strings.EqualFold(c.Kind, "deny") {
			g.exclude.addText(c.Text)
		} else if strings.EqualFold(c.Kind, "allow") && strings.EqualFold(c.Origin, "human") {
			g.allow.addText(c.Text)
		}
	}
	g.strictTargets = payload.StrictTargets && !g.allow.empty()
	return g
}

// BuildTargetScopeGuardFromProject создаёт набор правил для проекта.
func BuildTargetScopeGuardFromProject(proj *database.Project) *TargetScopeGuard {
	if proj == nil {
		return NewTargetScopeGuard()
	}
	return BuildTargetScopeGuardFromScopeJSON(proj.ScopeJSON)
}

func (g *TargetScopeGuard) AddExcludeText(raw string) {
	if g == nil {
		return
	}
	g.exclude.addText(raw)
}

func (g *TargetScopeGuard) AddExcludeSeed(seed surfaceingest.ScopeSeed) {
	if g == nil {
		return
	}
	g.exclude.addSeed(seed)
}

func (g *TargetScopeGuard) AddAllowText(raw string) {
	if g == nil {
		return
	}
	g.allow.addText(raw)
}

func (g *TargetScopeGuard) AddAllowSeed(seed surfaceingest.ScopeSeed) {
	if g == nil {
		return
	}
	g.allow.addSeed(seed)
}

func (g *TargetScopeGuard) EnableStrictTargets(strict bool) {
	if g == nil {
		return
	}
	g.strictTargets = strict && !g.allow.empty()
}

func (g *TargetScopeGuard) StrictTargetsEnabled() bool {
	return g != nil && g.strictTargets && !g.allow.empty()
}

func (g *TargetScopeGuard) Empty() bool {
	return g == nil || (g.exclude.empty() && !g.StrictTargetsEnabled())
}

func normalizeCandidateHost(candidate string) string {
	c := strings.TrimSuffix(strings.ToLower(strings.TrimSpace(candidate)), ".")
	if strings.HasPrefix(c, "[") && strings.HasSuffix(c, "]") {
		c = c[1 : len(c)-1]
	}
	return c
}

func looksLikeFilename(host string) bool {
	idx := strings.LastIndexByte(host, '.')
	if idx <= 0 || idx >= len(host)-1 {
		return false
	}
	return nonHostExtensions[host[idx+1:]]
}

func decodeSimplePercent(s string) string {
	for i := 0; i < 2; i++ {
		if !strings.Contains(s, "%") {
			break
		}
		if u, err := url.QueryUnescape(s); err == nil && u != s {
			s = u
		} else {
			break
		}
	}
	return s
}

func (g *TargetScopeGuard) CheckHostOrIP(candidate string) *ScopeViolation {
	return g.checkHostOrIPWithMode(candidate, ScopeCheckFull)
}

func (g *TargetScopeGuard) checkHostOrIPWithMode(candidate string, mode ScopeCheckMode) *ScopeViolation {
	if g == nil || mode == ScopeCheckSkip {
		return nil
	}
	c := normalizeCandidateHost(candidate)
	if c == "" {
		return nil
	}
	if matched, rule, ok := g.exclude.match(c); ok {
		return &ScopeViolation{Kind: "excluded", Matched: matched, Rule: "excluded_" + rule}
	}
	if mode == ScopeCheckFull && g.StrictTargetsEnabled() {
		if _, _, ok := g.allow.match(c); !ok {
			return &ScopeViolation{Kind: "outside_allowlist", Matched: c, Rule: "strict_targets"}
		}
	}
	return nil
}

func (g *TargetScopeGuard) CheckText(text string) *ScopeViolation {
	return g.CheckTextWithMode(text, ScopeCheckFull)
}

func (g *TargetScopeGuard) CheckTextWithMode(text string, mode ScopeCheckMode) *ScopeViolation {
	if g.Empty() || mode == ScopeCheckSkip || strings.TrimSpace(text) == "" {
		return nil
	}
	decoded := decodeSimplePercent(text)

	// Сначала проверяем явно указанные URL.
	for _, raw := range scopeURLRe.FindAllString(decoded, 64) {
		if u, err := url.Parse(strings.TrimRight(raw, `.,;:!)'"`)); err == nil && u.Hostname() != "" {
			if v := g.checkHostOrIPWithMode(u.Hostname(), mode); v != nil {
				return v
			}
		}
	}

	// Проверяем IPv4, учитывая, что похожую запись могут использовать для номера версии.
	for _, loc := range scopeIPRe.FindAllStringIndex(decoded, 64) {
		ip := decoded[loc[0]:loc[1]]
		if _, err := netip.ParseAddr(ip); err != nil {
			continue
		}
		if loc[0] > 0 && (decoded[loc[0]-1] == 'v' || decoded[loc[0]-1] == 'V') {
			// Исключения проверяются даже в строках, похожих на номера версий.
			if v := g.checkHostOrIPWithMode(ip, ScopeCheckExcludeOnly); v != nil {
				return v
			}
			continue
		}
		if v := g.checkHostOrIPWithMode(ip, mode); v != nil {
			return v
		}
	}

	// При проверке доменов отличаем адреса от имён файлов и частей пути.
	for _, loc := range scopeHostRe.FindAllStringSubmatchIndex(decoded, 64) {
		if len(loc) < 4 {
			continue
		}
		host := decoded[loc[2]:loc[3]]
		// Исключения действуют для каждого распознанного имени.
		if v := g.checkHostOrIPWithMode(host, ScopeCheckExcludeOnly); v != nil {
			return v
		}
		if mode == ScopeCheckFull && g.StrictTargetsEnabled() {
			if looksLikeFilename(strings.ToLower(host)) {
				continue
			}
			// Имя после разделителя пути может быть частью имени файла.
			if loc[2] > 0 && (decoded[loc[2]-1] == '/' || decoded[loc[2]-1] == '\\') {
				continue
			}
			if v := g.checkHostOrIPWithMode(host, ScopeCheckFull); v != nil {
				return v
			}
		}
	}
	return nil
}

func (g *TargetScopeGuard) CheckValue(val any) *ScopeViolation {
	return g.CheckValueWithMode(val, ScopeCheckFull)
}

func (g *TargetScopeGuard) CheckValueWithMode(val any, mode ScopeCheckMode) *ScopeViolation {
	if g.Empty() || mode == ScopeCheckSkip || val == nil {
		return nil
	}
	raw, err := json.Marshal(val)
	if err != nil {
		return g.CheckTextWithMode(fmt.Sprint(val), mode)
	}
	return g.CheckTextWithMode(string(raw), mode)
}

// ScopeToolPolicy выбирает способ проверки адресов. Разрешения пользователя проверяются отдельно.
func ScopeToolPolicy(toolName string) ScopeCheckMode {
	name := strings.TrimSpace(toolName)
	if name == "" {
		return ScopeCheckFull
	}
	if strings.HasPrefix(name, "assessment_") ||
		strings.HasPrefix(name, "project_") ||
		strings.HasPrefix(name, "blackboard_") ||
		strings.HasPrefix(name, "memory_") ||
		strings.HasPrefix(name, "knowledge_") {
		return ScopeCheckSkip
	}
	switch name {
	case "record_vulnerability", "list_vulnerabilities", "get_vulnerability", "update_vulnerability_status",
		"create_asset", "update_asset", "query_assets", "list_assets", "delete_asset",
		"record_coverage", "lookup_security_taxonomy",
		"read_http_evidence", "bind_http_evidence",
		"read_file", "write_file", "edit_file", "ls", "glob", "grep",
		"TaskCreate", "TaskUpdate", "TaskGet", "TaskList", "write_todos", "skill",
		"analyze_image":
		return ScopeCheckSkip
	case "web_search", "web_fetch":
		return ScopeCheckExcludeOnly
	default:
		return ScopeCheckFull
	}
}

// EvaluateProjectScope проверяет переданные адреса по правилам связанного проекта.
// Если проект не передан явно, используем его привязку к диалогу.
func EvaluateProjectScope(db *database.DB, ctx context.Context, projectID, conversationID, toolName string, args any) error {
	if db == nil {
		return nil
	}
	mode := ScopeToolPolicy(toolName)
	if mode == ScopeCheckSkip {
		return nil
	}
	pid := strings.TrimSpace(projectID)
	if pid == "" && strings.TrimSpace(conversationID) != "" {
		if resolved, err := db.GetConversationProjectID(strings.TrimSpace(conversationID)); err == nil {
			pid = strings.TrimSpace(resolved)
		}
	}
	return checkProjectArguments(db, pid, args, mode)
}

// EvaluateExternalProjectScope проверяет все внешние MCP по правилам проекта.
// Исключения для встроенных инструментов относятся только к их локальным реализациям.
func EvaluateExternalProjectScope(db *database.DB, projectID, conversationID string, args any) error {
	if db == nil {
		return fmt.Errorf("действие заблокировано, база правил проекта недоступна")
	}
	pid := strings.TrimSpace(projectID)
	if cid := strings.TrimSpace(conversationID); pid == "" && cid != "" {
		resolved, err := db.GetConversationProjectID(cid)
		if err != nil {
			return fmt.Errorf("действие заблокировано, не удалось определить проект диалога")
		}
		pid = resolved
	}
	return checkProjectArguments(db, pid, args, ScopeCheckFull)
}

func checkProjectArguments(db *database.DB, pid string, args any, mode ScopeCheckMode) error {
	if pid == "" {
		return nil
	}
	proj, err := db.GetProject(pid)
	if err != nil || proj == nil {
		// Невозможность загрузить известный проект не означает отсутствие ограничений.
		return fmt.Errorf("действие заблокировано, не удалось прочитать ограничения проекта")
	}
	guard := BuildTargetScopeGuardFromProject(proj)
	if v := guard.CheckValueWithMode(args, mode); v != nil {
		return v
	}
	return nil
}
