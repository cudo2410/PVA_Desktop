import { describe, it, expect } from 'vitest'
import { ActionRegistry } from './ActionRegistry'
import { ValidationError } from '../models/ModelError'

describe('ActionRegistry (FR-11 Extension Point)', () => {
  it('khởi tạo đầy đủ các hành động mặc định với mức rủi ro đúng chuẩn', () => {
    const registry = new ActionRegistry()

    expect(registry.list()).toHaveLength(4)
    expect(registry.getRiskLevel('create_task')).toBe('low')
    expect(registry.getRiskLevel('set_reminder')).toBe('low')
    expect(registry.getRiskLevel('open_url')).toBe('medium')
    expect(registry.getRiskLevel('open_app')).toBe('medium')

    expect(registry.requiresConfirmation('create_task')).toBe(false)
    expect(registry.requiresConfirmation('open_url')).toBe(true)
    expect(registry.requiresConfirmation('open_app')).toBe(true)
  })

  it('cho phép đăng ký thêm hành động mới cho FR-11 và mặc định yêu cầu xác nhận với hành động lạ', () => {
    const registry = new ActionRegistry()
    registry.register({
      id: 'run_macro',
      name: 'Chạy chuỗi thao tác',
      description: 'Thực thi macro nhiều bước trên Desktop',
      riskLevel: 'high',
      requiresAllowlist: true,
      requiresFirstTimeConfirmation: true
    })

    expect(registry.get('run_macro')?.riskLevel).toBe('high')
    expect(registry.requiresConfirmation('run_macro')).toBe(true)
    expect(registry.requiresConfirmation('unknown_action')).toBe(true)
    expect(registry.getRiskLevel('unknown_action')).toBe('high')

    expect(() =>
      registry.register({
        id: '   ',
        name: 'Invalid',
        description: 'Invalid',
        riskLevel: 'low',
        requiresAllowlist: false,
        requiresFirstTimeConfirmation: false
      })
    ).toThrow(ValidationError)
  })
})
