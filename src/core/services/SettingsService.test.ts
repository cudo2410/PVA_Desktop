import { describe, it, expect, vi } from 'vitest'
import { SettingsService, SETTINGS_KEYS } from './SettingsService'
import { DEFAULT_APP_SETTINGS } from '../models/AppSettings'
import type { SettingsRepository } from '../ports/SettingsRepository'
import { ValidationError } from '../models/ModelError'

function createFakeSettingsRepo(initial: Record<string, string> = {}): SettingsRepository {
  const store: Record<string, string> = { ...initial }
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
      for (const [k, v] of Object.entries(entries)) {
        store[k] = v
      }
    }
  }
}

describe('SettingsService (FR-07)', () => {
  it('trả về giá trị mặc định khi cơ sở dữ liệu trống hoặc giá trị cũ bị hỏng', async () => {
    const repo = createFakeSettingsRepo({
      [SETTINGS_KEYS.theme]: 'purple_neon',
      [SETTINGS_KEYS.avatarMode]: 'hologram',
      [SETTINGS_KEYS.model]: 'invalid model !!'
    })
    const service = new SettingsService(repo)

    const settings = await service.getSettings()
    expect(settings).toEqual(DEFAULT_APP_SETTINGS)
  })

  it('cập nhật hợp lệ cả 4 trường cấu hình và gọi callback onSettingsChanged', async () => {
    const repo = createFakeSettingsRepo()
    const onSettingsChanged = vi.fn()
    const service = new SettingsService(repo, { onSettingsChanged })

    const updated = await service.updateSettings({
      theme: 'light',
      model: '  qwen3:4b  ',
      chatPersistence: false,
      avatarMode: 'static'
    })

    expect(updated).toEqual({
      theme: 'light',
      model: 'qwen3:4b',
      chatPersistence: false,
      avatarMode: 'static'
    })
    expect(onSettingsChanged).toHaveBeenCalledWith(updated)
    expect(await service.getSettings()).toEqual(updated)
  })

  it('từ chối giá trị sai miền cho phép với ValidationError', async () => {
    const repo = createFakeSettingsRepo()
    const service = new SettingsService(repo)

    await expect(service.updateSettings({ theme: 'sepia' as unknown as 'light' })).rejects.toThrow(
      ValidationError
    )

    await expect(
      service.updateSettings({ avatarMode: '3d_ultra' as unknown as 'animated' })
    ).rejects.toThrow(ValidationError)

    await expect(service.updateSettings({ model: '' })).rejects.toThrow(ValidationError)
    await expect(service.updateSettings({ model: 'a' })).rejects.toThrow(ValidationError)
    await expect(service.updateSettings({ model: 'qwen3 4b; rm -rf' })).rejects.toThrow(
      ValidationError
    )
    await expect(
      service.updateSettings({ chatPersistence: 'yes' as unknown as boolean })
    ).rejects.toThrow(ValidationError)
  })

  it('khôi phục cấu hình mặc định qua resetSettings()', async () => {
    const repo = createFakeSettingsRepo({
      [SETTINGS_KEYS.theme]: 'light',
      [SETTINGS_KEYS.model]: 'gemma3:4b',
      [SETTINGS_KEYS.chatPersistence]: 'false',
      [SETTINGS_KEYS.avatarMode]: 'off'
    })
    const onSettingsChanged = vi.fn()
    const service = new SettingsService(repo, { onSettingsChanged })

    const reset = await service.resetSettings()
    expect(reset).toEqual(DEFAULT_APP_SETTINGS)
    expect(onSettingsChanged).toHaveBeenCalledWith(DEFAULT_APP_SETTINGS)
  })
})
