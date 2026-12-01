-- =============================================================================
-- PVA (Personal Virtual Assistant) - Migration 003: Expand profile_items for Long-Term Memory (FR-08 / FR-13)
-- Mở rộng bảng profile_items với source, category, created_at, updated_at và trigger cập nhật thời gian
-- =============================================================================

CREATE TABLE IF NOT EXISTS profile_items_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  source TEXT NOT NULL DEFAULT 'user' CHECK (source IN ('user', 'inferred')),
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'preference', 'work', 'fact')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO profile_items_new (id, key, value, enabled)
SELECT id, key, value, enabled FROM profile_items;

DROP TABLE profile_items;
ALTER TABLE profile_items_new RENAME TO profile_items;

CREATE INDEX IF NOT EXISTS idx_profile_items_enabled ON profile_items (enabled);
CREATE INDEX IF NOT EXISTS idx_profile_items_source_enabled ON profile_items (source, enabled);

CREATE TRIGGER IF NOT EXISTS trg_profile_items_updated_at
AFTER UPDATE ON profile_items FOR EACH ROW BEGIN
  UPDATE profile_items SET updated_at = datetime('now') WHERE id = OLD.id;
END;
