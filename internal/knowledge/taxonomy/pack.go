// Package taxonomy provides a small, offline classification reference.
package taxonomy

import (
	"embed"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
)

//go:embed wstg.json cwe.json attack.json
var data embed.FS

// The date qualifies a working OWASP checklist, independently of official releases.
const wstgSnapshotPrefix = "WSTG-20261208-"

type Entry struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	Summary    string `json:"summary"`
	Historical bool   `json:"historical,omitempty"`
}

type Pack struct {
	entries map[string][]Entry
}

var Default = sync.OnceValues(load)

func load() (*Pack, error) {
	p := &Pack{entries: make(map[string][]Entry)}
	for _, source := range []string{"wstg", "cwe", "attack"} {
		raw, err := data.ReadFile(source + ".json")
		if err != nil {
			return nil, err
		}
		var entries []Entry
		if err := json.Unmarshal(raw, &entries); err != nil {
			return nil, fmt.Errorf("decode %s taxonomy: %w", source, err)
		}
		p.entries[source] = entries
	}
	return p, nil
}

func (p *Pack) Lookup(source, id string) (Entry, bool) {
	source = strings.ToLower(strings.TrimSpace(source))
	id = strings.TrimSpace(id)
	entries := p.entries[source]
	if entry, ok := entryByID(entries, id); ok {
		return entry, true
	}
	// Unchanged and newly assigned IDs can use the same dated spelling as reused IDs.
	suffix, dated := strings.CutPrefix(strings.ToUpper(id), wstgSnapshotPrefix)
	if source != "wstg" || !dated || strings.Count(suffix, "-") != 1 {
		return Entry{}, false
	}
	entry, ok := entryByID(entries, "WSTG-"+suffix)
	if !ok || entry.Historical {
		return Entry{}, false
	}
	entry.ID = wstgSnapshotPrefix + suffix
	return entry, true
}

func entryByID(entries []Entry, id string) (Entry, bool) {
	for _, entry := range entries {
		if strings.EqualFold(entry.ID, id) {
			return entry, true
		}
	}
	return Entry{}, false
}

func (p *Pack) Search(source, query string, limit int) []Entry {
	query = strings.ToLower(strings.TrimSpace(query))
	terms := strings.Fields(query)
	if len(terms) == 0 {
		return nil
	}
	if limit <= 0 {
		limit = 5
	}
	limit = min(limit, 20)
	source = strings.ToLower(strings.TrimSpace(source))
	results := make([]Entry, 0, limit)
	searchWSTG42 := source == "wstg" && strings.HasPrefix(query, "wstg-v42-")
	searchDatedWSTG := source == "wstg" && strings.HasPrefix(query, strings.ToLower(wstgSnapshotPrefix))
	exact, found := p.Lookup(source, query)
	if found {
		results = append(results, exact)
		if source == "wstg" && exact.Historical {
			// A bare ID in an older report keeps its meaning. Show the current
			// interpretation alongside it if OWASP has reassigned the number.
			if limit > 1 {
				if current, ok := p.Lookup(source, wstgSnapshotPrefix+strings.TrimPrefix(exact.ID, "WSTG-")); ok {
					results = append(results, current)
				}
			}
			return results
		}
	}
	var historical []Entry
	for _, entry := range p.entries[source] {
		if len(results) == limit {
			break
		}
		if !searchWSTG42 && strings.HasPrefix(entry.ID, "WSTG-v42-") {
			continue
		}
		ids := entry.ID
		if suffix, dated := strings.CutPrefix(entry.ID, wstgSnapshotPrefix); dated {
			ids += " WSTG-" + suffix
		} else if searchDatedWSTG {
			if entry.Historical {
				continue
			}
			entry.ID = wstgSnapshotPrefix + strings.TrimPrefix(entry.ID, "WSTG-")
			ids = entry.ID
		}
		if found && entry.ID == exact.ID {
			continue
		}
		text := strings.ToLower(ids + " " + entry.Title + " " + entry.Summary)
		if !containsAll(text, terms) {
			continue
		}
		if entry.Historical {
			if len(historical) < limit {
				historical = append(historical, entry)
			}
			continue
		}
		results = append(results, entry)
	}
	if len(results) == 0 && len(historical) != 0 {
		return historical
	}
	return results
}

func containsAll(text string, terms []string) bool {
	for _, term := range terms {
		if !strings.Contains(text, term) {
			return false
		}
	}
	return true
}
