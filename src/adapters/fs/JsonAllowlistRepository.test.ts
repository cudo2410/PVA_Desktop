import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { JsonAllowlistRepository } from './JsonAllowlistRepository'
import type { AllowlistEntry } from '../../core/models/Allowlist'

describe('JsonAllowlistRepository Adapter', () => {
  let tempDir: string

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'pva-allowlist-'))
  })

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('tự khởi tạo userFilePath từ defaultFilePath và lưu nguyên tử các thay đổi', async () => {
    const defaultFile = join(tempDir, 'default.allowlist.json')
    const userFile = join(tempDir, 'user', 'allowlist.json')

    const initial: AllowlistEntry[] = [
      {
        id: 'youtube',
        name: 'YouTube',
        kind: 'url',
        target: 'https://www.youtube.com',
        aliases: ['youtube', 'yt'],
        enabled: true
      }
    ]
    writeFileSync(defaultFile, JSON.stringify(initial), 'utf-8')

    const repo = new JsonAllowlistRepository({
      userFilePath: userFile,
      defaultFilePath: defaultFile
    })

    const loaded = await repo.loadAll()
    expect(loaded).toHaveLength(1)
    expect(loaded[0].id).toBe('youtube')
    expect(existsSync(userFile)).toBe(true)

    const updated: AllowlistEntry[] = [
      ...loaded,
      {
        id: 'notepad',
        name: 'Notepad',
        kind: 'app',
        target: 'notepad.exe',
        aliases: ['notepad'],
        enabled: true
      }
    ]
    await repo.saveAll(updated)

    const reloaded = await repo.loadAll()
    expect(reloaded).toHaveLength(2)
    expect(reloaded.map((e) => e.id)).toEqual(['youtube', 'notepad'])
  })
})
