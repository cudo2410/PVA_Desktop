import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Database from 'better-sqlite3'
import { join } from 'path'
import { initDatabase, closeDatabase } from './database'
import { runMigrations } from './migrator'
import { SqliteProfileRepository } from './SqliteProfileRepository'
import { ProfileService } from '../../core/services/ProfileService'
import { DatabaseError } from '../../core/models/ModelError'

describe('SqliteProfileRepository & ProfileService Integration', () => {
  let db: Database.Database
  let repo: SqliteProfileRepository
  let service: ProfileService
  const migrationsDir = join(process.cwd(), 'migrations')

  beforeEach(async () => {
    closeDatabase()
    db = initDatabase({ inMemory: true })
    await runMigrations(db, migrationsDir)
    repo = new SqliteProfileRepository(db)
    service = new ProfileService(repo)
  })

  afterEach(() => {
    closeDatabase()
  })

  it('thêm, cập nhật theo khóa, bật/tắt, xóa và xóa toàn bộ trên SQLite', async () => {
    const a = await service.upsertItem({
      key: 'Ngành học',
      value: 'Kỹ thuật máy tính',
      category: 'work'
    })
    const b = await service.upsertItem({
      key: 'Sở thích',
      value: 'Cà phê sữa đá',
      category: 'preference'
    })

    expect(a.id).toBeGreaterThan(0)
    expect(a.source).toBe('user')
    expect(a.category).toBe('work')
    expect(await service.listItems()).toHaveLength(2)

    // Bật/tắt
    const toggled = await service.toggleItem(b.id, false)
    expect(toggled.enabled).toBe(false)
    expect(await service.listEnabledItems()).toHaveLength(1)

    // Xóa từng mục
    await service.deleteItem(a.id)
    expect(await service.listItems()).toHaveLength(1)

    // Xóa toàn bộ
    const cleared = await service.clearAll()
    expect(cleared).toBe(1)
    expect(await service.listItems()).toHaveLength(0)
  })

  it('ném DatabaseError khi cơ sở dữ liệu đã đóng', async () => {
    db.close()
    await expect(repo.list()).rejects.toThrow(DatabaseError)
  })
})
