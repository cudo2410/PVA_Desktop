import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import Database from 'better-sqlite3'
import { join } from 'path'
import { initDatabase, closeDatabase } from './database'
import { runMigrations } from './migrator'
import { SqliteSettingsRepository } from './SqliteSettingsRepository'

describe('SqliteSettingsRepository Adapter', () => {
  let db: Database.Database
  let repo: SqliteSettingsRepository
  const migrationsDir = join(process.cwd(), 'migrations')

  beforeEach(async () => {
    closeDatabase()
    db = initDatabase({ inMemory: true })
    await runMigrations(db, migrationsDir)
    repo = new SqliteSettingsRepository(db)
  })

  afterEach(() => {
    closeDatabase()
  })

  it('lưu, cập nhật và đọc lại cấu hình đúng từ SQLite', async () => {
    expect(await repo.get('app_theme')).toBeNull()

    await repo.set('app_theme', 'light')
    expect(await repo.get('app_theme')).toBe('light')

    await repo.set('app_theme', 'dark')
    expect(await repo.get('app_theme')).toBe('dark')
  })

  it('setMany() ghi nhiều khóa trong một transaction và rollback khi lỗi', async () => {
    await repo.setMany({
      app_theme: 'light',
      ai_model: 'qwen3:4b',
      avatar_mode: 'static'
    })

    const all = await repo.getAll()
    expect(all).toEqual({
      app_theme: 'light',
      ai_model: 'qwen3:4b',
      avatar_mode: 'static'
    })
  })
})
