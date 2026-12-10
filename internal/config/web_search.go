package config

// WebSearchConfig задаёт собственные ключи и прокси поиска независимо от модели и перехвата трафика.
// Отдельный метод API настроек выдаёт только сведения о наличии ключей.
type WebSearchConfig struct {
	Enabled        bool   `yaml:"enabled"`
	Provider       string `yaml:"provider"`
	BraveAPIKey    string `yaml:"brave_api_key,omitempty" json:"-"`
	TavilyAPIKey   string `yaml:"tavily_api_key,omitempty" json:"-"`
	DeepSeekAPIKey string `yaml:"deepseek_api_key,omitempty" json:"-"`
	ProxyURL       string `yaml:"proxy_url,omitempty" json:"-"`
	MaxResults     int    `yaml:"max_results"`
	TimeoutSeconds int    `yaml:"timeout_seconds"`
}
