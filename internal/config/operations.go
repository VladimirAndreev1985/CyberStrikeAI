package config

// OperationsConfig управляет общими службами исследования, диагностики и выполнения задач.
// Аргументы инструментов не могут менять секреты и корневые каталоги хранилищ.
type OperationsConfig struct {
	FetchEnabled     bool          `yaml:"fetch_enabled" json:"fetch_enabled"`
	HTTPEnabled      bool          `yaml:"http_enabled" json:"http_enabled"`
	RecordHTTP       bool          `yaml:"record_http" json:"record_http"`
	RecordLLM        bool          `yaml:"record_llm" json:"record_llm"`
	RetentionDays    int           `yaml:"retention_days" json:"retention_days"`
	MaxBodyBytes     int           `yaml:"max_body_bytes" json:"max_body_bytes"`
	AllowPrivateHTTP bool          `yaml:"allow_private_http" json:"allow_private_http"`
	ScriptReview     bool          `yaml:"script_review" json:"script_review"`
	Sandbox          SandboxConfig `yaml:"sandbox" json:"sandbox"`
}
type SandboxConfig struct {
	Enabled   bool    `yaml:"enabled" json:"enabled"`
	Image     string  `yaml:"image" json:"image"`
	Network   string  `yaml:"network" json:"network"` // none | bridge | сеть, заранее созданная администратором
	MemoryMiB int     `yaml:"memory_mib" json:"memory_mib"`
	CPUs      float64 `yaml:"cpus" json:"cpus"`
	PIDs      int     `yaml:"pids" json:"pids"`
}
