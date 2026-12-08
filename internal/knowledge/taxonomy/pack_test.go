package taxonomy

import "testing"

func TestReferencePack(t *testing.T) {
	pack, err := Default()
	if err != nil {
		t.Fatal(err)
	}
	for source, id := range map[string]string{"wstg": "WSTG-SESS-02", "cwe": "CWE-89", "attack": "T1078.001"} {
		if entry, ok := pack.Lookup(source, id); !ok || entry.ID != id {
			t.Fatalf("%s lookup: %+v", source, entry)
		}
	}
	if out := pack.Search("attack", " t1078 ", 2); len(out) != 2 || out[0].ID != "T1078" {
		t.Fatalf("exact match order: %+v", out)
	}
	if out := pack.Search("wstg", "encrypted CREDENTIALS", 0); len(out) != 1 || out[0].ID != "WSTG-ATHN-01" {
		t.Fatalf("AND search: %+v", out)
	}
	pack = &Pack{entries: map[string][]Entry{"fixture": make([]Entry, 25)}}
	for i := range pack.entries["fixture"] {
		pack.entries["fixture"][i].Title = "searchable"
	}
	if len(pack.Search("fixture", "searchable", 0)) != 5 || len(pack.Search("fixture", "searchable", 100)) != 20 {
		t.Fatal("incorrect result limits")
	}
}

func TestExpandedReferencePack(t *testing.T) {
	pack, err := Default()
	if err != nil {
		t.Fatal(err)
	}
	for _, fixture := range []struct {
		source string
		count  int
		ids    []string
	}{
		{"wstg", 289, []string{"WSTG-APIT-02", "WSTG-ATHZ-04", "WSTG-INPV-05", "WSTG-v42-INPV-05", "WSTG-INJT-05", "WSTG-CONF-05", "WSTG-SESS-09"}},
		{"cwe", 956, []string{"CWE-78", "CWE-285", "CWE-295", "CWE-601", "CWE-639", "CWE-732", "CWE-863", "CWE-1321"}},
		{"attack", 706, []string{"T1021.001", "T1046", "T1059.001", "T1087.002", "T1110.003", "T1550.002"}},
	} {
		entries := pack.entries[fixture.source]
		if len(entries) < fixture.count {
			t.Fatalf("%s entry count: %d", fixture.source, len(entries))
		}
		seen := make(map[string]bool, len(entries))
		for _, item := range entries {
			if item.ID == "" || item.Title == "" || seen[item.ID] {
				t.Fatalf("%s has an invalid or duplicate entry: %+v", fixture.source, item)
			}
			seen[item.ID] = true
		}
		for _, id := range fixture.ids {
			item, ok := pack.Lookup(fixture.source, id)
			if !ok || item.ID != id {
				t.Fatalf("%s cannot resolve %s", fixture.source, id)
			}
		}
	}
	if out := pack.Search("wstg", "api broken object", 20); len(out) == 0 || out[0].ID != "WSTG-APIT-02" {
		t.Fatalf("API search: %+v", out)
	}
	if out := pack.Search("wstg", "wstg-v42-inpv-05", 1); len(out) != 1 || out[0].Title != "Testing for SQL Injection" {
		t.Fatalf("versioned WSTG search: %+v", out)
	}
}

func TestWSTGWorkingChecklistReferences(t *testing.T) {
	pack, err := Default()
	if err != nil {
		t.Fatal(err)
	}
	for id, title := range map[string]string{
		"WSTG-CONF-07":            "HTTP Strict Transport Security",
		"WSTG-20261208-CONF-07":   "File Permissions",
		" wstg-20261208-conf-02 ": "Application Platform Configuration",
		"WSTG-20261208-APIT-08":   "GraphQL",
		"WSTG-APIT-99":            "GraphQL",
		"WSTG-v42-INPV-13":        "Testing for Format String Injection",
	} {
		if e, ok := pack.Lookup("wstg", id); !ok || e.Title != title {
			t.Errorf("lookup %q: got %+v, want %q", id, e, title)
		}
	}
	if _, ok := pack.Lookup("wstg", "WSTG-20261208-APIT-99"); ok {
		t.Error("retired number resolves in the working checklist")
	}
	for _, limit := range []int{1, 2} {
		out := pack.Search("wstg", " wstg-conf-07 ", limit)
		if len(out) != limit || out[0].ID != "WSTG-CONF-07" || (limit == 2 && out[1].ID != "WSTG-20261208-CONF-07") {
			t.Errorf("reused number with limit %d: %+v", limit, out)
		}
	}
	if out := pack.Search("wstg", "GraphQL", 5); len(out) != 1 || out[0].ID != "WSTG-APIT-08" {
		t.Errorf("keyword search should return the current number: %+v", out)
	}
	if out := pack.Search("wstg", "WSTG-INJT-", 1); len(out) != 1 || out[0].ID != "WSTG-20261208-INJT-01" {
		t.Errorf("category search should include reassigned numbers: %+v", out)
	}
	if out := pack.Search("wstg", "WSTG-20261208-WASM-", 10); len(out) != 6 || out[0].ID != "WSTG-20261208-WASM-01" {
		t.Errorf("dated category search: %+v", out)
	}
}
