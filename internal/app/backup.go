package app

import (
	"context"
	"cyberstrike-ai/internal/backup"
	"cyberstrike-ai/internal/config"
)

// RestoreBackup запрещает восстановление, пока сервер удерживает блокировку целевой базы.
func RestoreBackup(ctx context.Context, cfg *config.Config, configPath, archive string) error {
	return RestoreBackupWithPassphrase(ctx, cfg, configPath, archive, "")
}

// RestoreBackupWithPassphrase восстанавливает зашифрованную или прежнюю копию под блокировкой экземпляра.
func RestoreBackupWithPassphrase(ctx context.Context, cfg *config.Config, configPath, archive, passphrase string) error {
	path := cfg.Database.Path
	if path == "" {
		path = "data/conversations.db"
	}
	unlock, e := lockDatabaseInstance(path)
	if e != nil {
		return e
	}
	defer unlock()
	return backup.RestoreWithPassphrase(ctx, cfg, configPath, archive, passphrase)
}
