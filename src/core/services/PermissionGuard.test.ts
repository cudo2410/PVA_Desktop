import { describe, it, expect, vi } from 'vitest'
import { PermissionGuard } from './PermissionGuard'
import type { AllowlistEntry } from '../models/Allowlist'
import type { AllowlistRepository } from '../ports/AllowlistRepository'
import type { SettingsRepository } from '../ports/SettingsRepository'
import type { TargetLauncher } from '../ports/TargetLauncher'
import { ValidationError } from '../models/ModelError'

function createFakeAllowlistRepo(initial: AllowlistEntry[]): AllowlistRepository {
  let entries = initial.map((e) => ({ ...e, aliases: [...e.aliases] }))
  return {
    async loadAll(): Promise<AllowlistEntry[]> {
      return entries.map((e) => ({ ...e, aliases: [...e.aliases] }))
    },
    async saveAll(next: AllowlistEntry[]): Promise<void> {
      entries = next.map((e) => ({ ...e, aliases: [...e.aliases] }))
    }
  }
}

function createFakeSettingsRepo(): SettingsRepository {
  const store: Record<string, string> = {}
  return {
    async get(key: string): Promise<string | null> {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null
    },
    async set(key: string, value: string): Promise<void> {
      store[key] = value
    },
    async getAll(): Promise<Record<string, string>> {
      return { ...store }
    },
    async setMany(entries: Record<string, string>): Promise<void> {
      Object.assign(store, entries)
    }
  }
}

describe('PermissionGuard (FR-10 / UC-09)', () => {
  const sampleEntries: AllowlistEntry[] = [
    {
      id: 'youtube',
      name: 'YouTube',
      kind: 'url',
      target: 'https://www.youtube.com',
      aliases: ['youtube', 'youtube.com', 'yt'],
      enabled: true
    },
    {
      id: 'notepad',
      name: 'Notepad',
      kind: 'app',
      target: 'notepad.exe',
      aliases: ['notepad', 'sổ tay'],
      enabled: true
    },
    {
      id: 'disabled-site',
      name: 'Blocked Test',
      kind: 'url',
      target: 'https://example.org',
      aliases: ['example'],
      enabled: false
    }
  ]

  it('từ chối mục ngoài allowlist, mục đang tắt và URL/lệnh không an toàn', async () => {
    const launcher: TargetLauncher = {
      openUrl: vi.fn(),
      launchApp: vi.fn()
    }
    const guard = new PermissionGuard({
      allowlistRepository: createFakeAllowlistRepo(sampleEntries),
      settingsRepository: createFakeSettingsRepo(),
      launcher
    })

    const unknownRes = await guard.requestOpen('Steam')
    expect(unknownRes.status).toBe('denied')
    if (unknownRes.status === 'denied') {
      expect(unknownRes.code).toBe('NOT_IN_ALLOWLIST')
    }

    const disabledRes = await guard.requestOpen('example')
    expect(disabledRes.status).toBe('denied')
    if (disabledRes.status === 'denied') {
      expect(disabledRes.code).toBe('ENTRY_DISABLED')
    }

    const httpRes = await guard.requestOpen('http://evil.com')
    expect(httpRes.status).toBe('denied')
    if (httpRes.status === 'denied') {
      expect(httpRes.code).toBe('UNSAFE_TARGET')
    }

    const batRes = await guard.requestOpen('run_hack.bat')
    expect(batRes.status).toBe('denied')
    if (batRes.status === 'denied') {
      expect(batRes.code).toBe('UNSAFE_TARGET')
    }

    expect(launcher.openUrl).not.toHaveBeenCalled()
    expect(launcher.launchApp).not.toHaveBeenCalled()
  })

  it('UC-09: yêu cầu xác nhận khi mở lần đầu, ghi nhớ mục đã xác nhận cho các lần sau', async () => {
    const launcher: TargetLauncher = {
      openUrl: vi.fn().mockResolvedValue(undefined),
      launchApp: vi.fn().mockResolvedValue(undefined)
    }
    const guard = new PermissionGuard({
      allowlistRepository: createFakeAllowlistRepo(sampleEntries),
      settingsRepository: createFakeSettingsRepo(),
      launcher
    })

    // Lần 1: yêu cầu xác nhận, chưa mở
    const first = await guard.requestOpen('youtube.com')
    expect(first.status).toBe('needs_confirmation')
    expect(launcher.openUrl).not.toHaveBeenCalled()

    // Người dùng xác nhận mở và ghi nhớ
    const confirmed = await guard.confirmAndOpen('youtube', true)
    expect(confirmed.status).toBe('executed')
    expect(launcher.openUrl).toHaveBeenCalledWith('https://www.youtube.com')

    // Lần 2: đã ghi nhớ -> mở thẳng không hỏi lại
    const second = await guard.requestOpen('yt')
    expect(second.status).toBe('executed')
    expect(launcher.openUrl).toHaveBeenCalledTimes(2)
  })

  it('tự động xóa ghi nhớ xác nhận nếu người dùng sửa target của mục trong allowlist', async () => {
    const launcher: TargetLauncher = {
      openUrl: vi.fn().mockResolvedValue(undefined),
      launchApp: vi.fn().mockResolvedValue(undefined)
    }
    const guard = new PermissionGuard({
      allowlistRepository: createFakeAllowlistRepo(sampleEntries),
      settingsRepository: createFakeSettingsRepo(),
      launcher
    })

    await guard.confirmAndOpen('youtube', true)
    const beforeEdit = await guard.listEntries()
    expect(beforeEdit.find((e) => e.id === 'youtube')?.confirmed).toBe(true)

    // Đổi URL đích
    await guard.upsertEntry({
      id: 'youtube',
      name: 'YouTube Music',
      kind: 'url',
      target: 'https://music.youtube.com',
      aliases: ['youtube', 'yt music'],
      enabled: true
    })

    const nextReq = await guard.requestOpen('yt music')
    expect(nextReq.status).toBe('needs_confirmation')
  })

  it('chặn thêm URL http:// hoặc file không phải .exe vào allowlist', async () => {
    const guard = new PermissionGuard({
      allowlistRepository: createFakeAllowlistRepo(sampleEntries),
      settingsRepository: createFakeSettingsRepo(),
      launcher: { openUrl: vi.fn(), launchApp: vi.fn() }
    })

    await expect(
      guard.upsertEntry({
        name: 'Insecure Site',
        kind: 'url',
        target: 'http://insecure.local'
      })
    ).rejects.toThrow(ValidationError)

    await expect(
      guard.upsertEntry({
        name: 'PowerShell Script',
        kind: 'app',
        target: 'C:\\tools\\evil.ps1'
      })
    ).rejects.toThrow(ValidationError)
  })
})
