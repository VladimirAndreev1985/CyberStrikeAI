package app

import (
	"context"
	"cyberstrike-ai/internal/backup"
	"cyberstrike-ai/internal/config"
)

// RestoreBackup запрещает восстановление, пока сервер удерживает блокировку целевой базы.
func RestoreBackup(ctx context.Context, cfg *config.Config, configPath, archive string) error {
	path := cfg.Database.Path
	if path == "" {
		path = "data/conversations.db"
	}
	unlock, e := lockDatabaseInstance(path)
	if e != nil {
		return e
	}
	defer unlock()
	return backup.Restore(ctx, cfg, configPath, archive)
}
