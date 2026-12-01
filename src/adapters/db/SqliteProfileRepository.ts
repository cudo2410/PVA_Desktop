import Database from 'better-sqlite3'
import { DatabaseError } from '../../core/models/ModelError'
import type {
  ProfileCategory,
  ProfileItem,
  ProfileSource,
  UpsertProfileItemInput
} from '../../core/models/ProfileItem'
import type { ProfileRepository } from '../../core/ports/ProfileRepository'
import { getDatabase } from './database'

interface ProfileRow {
  id: number
  key: string
  value: string
  enabled: number
  source: string
  category: string
  createdAt: string
  updatedAt: string
}

function mapRow(row: ProfileRow): ProfileItem {
  return {
    id: row.id,
    key: row.key,
    value: row.value,
    enabled: Boolean(row.enabled),
    source: row.source === 'inferred' ? 'inferred' : ('user' as ProfileSource),
    category: (['general', 'preference', 'work', 'fact'].includes(row.category)
      ? row.category
      : 'general') as ProfileCategory,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  }
}

export class SqliteProfileRepository implements ProfileRepository {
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

  async list(): Promise<ProfileItem[]> {
    return this.safeExecute(() => {
      const rows = this.db
        .prepare(
          `SELECT id, key, value, enabled, source, category, created_at as createdAt, updated_at as updatedAt
           FROM profile_items
           ORDER BY id DESC`
        )
        .all() as ProfileRow[]
      return rows.map(mapRow)
    }, 'lấy danh sách hồ sơ cá nhân')
  }

  async listEnabled(): Promise<ProfileItem[]> {
    return this.safeExecute(() => {
      const rows = this.db
        .prepare(
          `SELECT id, key, value, enabled, source, category, created_at as createdAt, updated_at as updatedAt
           FROM profile_items
           WHERE enabled = 1
           ORDER BY id ASC`
        )
        .all() as ProfileRow[]
      return rows.map(mapRow)
    }, 'lấy các mục hồ sơ đang bật')
  }

  async findById(id: number): Promise<ProfileItem | null> {
    return this.safeExecute(() => {
      const row = this.db
        .prepare(
          `SELECT id, key, value, enabled, source, category, created_at as createdAt, updated_at as updatedAt
           FROM profile_items
           WHERE id = ?`
        )
        .get(id) as ProfileRow | undefined
      return row ? mapRow(row) : null
    }, 'tìm mục hồ sơ cá nhân')
  }

  async upsert(input: UpsertProfileItemInput): Promise<ProfileItem> {
    return this.safeExecute(() => {
      const enabledInt = input.enabled === false ? 0 : 1
      const source = input.source ?? 'user'
      const category = input.category ?? 'general'

      this.db
        .prepare(
          `INSERT INTO profile_items (key, value, enabled, source, category)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET
             value = excluded.value,
             enabled = excluded.enabled,
             source = excluded.source,
             category = excluded.category,
             updated_at = datetime('now')`
        )
        .run(input.key, input.value, enabledInt, source, category)

      const row = this.db
        .prepare(
          `SELECT id, key, value, enabled, source, category, created_at as createdAt, updated_at as updatedAt
           FROM profile_items
           WHERE key = ?`
        )
        .get(input.key) as ProfileRow
      return mapRow(row)
    }, 'lưu mục hồ sơ cá nhân')
  }

  async setEnabled(id: number, enabled: boolean): Promise<ProfileItem | null> {
    return this.safeExecute(() => {
      const res = this.db
        .prepare("UPDATE profile_items SET enabled = ?, updated_at = datetime('now') WHERE id = ?")
        .run(enabled ? 1 : 0, id)
      if (res.changes === 0) return null
      const row = this.db
        .prepare(
          `SELECT id, key, value, enabled, source, category, created_at as createdAt, updated_at as updatedAt
           FROM profile_items
           WHERE id = ?`
        )
        .get(id) as ProfileRow | undefined
      return row ? mapRow(row) : null
    }, 'cập nhật trạng thái mục hồ sơ')
  }

  async delete(id: number): Promise<boolean> {
    return this.safeExecute(() => {
      const res = this.db.prepare('DELETE FROM profile_items WHERE id = ?').run(id)
      return res.changes > 0
    }, 'xóa mục hồ sơ cá nhân')
  }

  async clearAll(): Promise<number> {
    return this.safeExecute(() => {
      const tx = this.db.transaction(() => {
        const res = this.db.prepare('DELETE FROM profile_items').run()
        return res.changes
      })
      return tx()
    }, 'xóa toàn bộ hồ sơ cá nhân')
  }
}
