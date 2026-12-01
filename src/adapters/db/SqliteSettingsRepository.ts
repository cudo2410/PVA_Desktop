import Database from 'better-sqlite3'
import { DatabaseError } from '../../core/models/ModelError'
import type { SettingsRepository } from '../../core/ports/SettingsRepository'
import { getDatabase } from './database'

export class SqliteSettingsRepository implements SettingsRepository {
  private readonly db: Database.Database

  constructor(db?: Database.Database) {
    this.db = db || getDatabase()
  }

  private safeExecute<T>(fn: () => T, actionDesc: string): T {
    try {
      return fn()
    } catch (err: unknown) {
      if (err instanceof DatabaseError) {
        throw err
      }
      const detail = err instanceof Error ? err.message : String(err)
      throw new DatabaseError(`Không thể ${actionDesc} do cơ sở dữ liệu không khả dụng: ${detail}`)
    }
  }

  async get(key: string): Promise<string | null> {
    return this.safeExecute(() => {
      const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
        { value: string } | undefined
      return row ? row.value : null
    }, 'đọc cấu hình')
  }

  async set(key: string, value: string): Promise<void> {
    return this.safeExecute(() => {
      this.db
        .prepare(
          `INSERT INTO settings (key, value)
           VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        )
        .run(key, value)
    }, 'lưu cấu hình')
  }

  async getAll(): Promise<Record<string, string>> {
    return this.safeExecute(() => {
      const rows = this.db.prepare('SELECT key, value FROM settings').all() as Array<{
        key: string
        value: string
      }>
      const result: Record<string, string> = {}
      for (const row of rows) {
        result[row.key] = row.value
      }
      return result
    }, 'đọc toàn bộ cấu hình')
  }

  async setMany(entries: Record<string, string>): Promise<void> {
    return this.safeExecute(() => {
      const stmt = this.db.prepare(
        `INSERT INTO settings (key, value)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      const tx = this.db.transaction((pairs: Array<[string, string]>) => {
        for (const [k, v] of pairs) {
          stmt.run(k, v)
        }
      })
      tx(Object.entries(entries))
    }, 'cập nhật nhiều khóa cấu hình')
  }
}
