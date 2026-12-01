import type { ActionDefinition, ActionRiskLevel } from '../models/SystemAction'
import { ValidationError } from '../models/ModelError'

export const DEFAULT_SYSTEM_ACTIONS: readonly ActionDefinition[] = [
  {
    id: 'create_task',
    name: 'Tạo công việc',
    description: 'Thêm công việc mới vào danh sách Todo nội bộ của PVA.',
    riskLevel: 'low',
    requiresAllowlist: false,
    requiresFirstTimeConfirmation: false
  },
  {
    id: 'set_reminder',
    name: 'Đặt nhắc nhở',
    description: 'Đặt lịch nhắc nhở trong ứng dụng và thông báo hệ điều hành.',
    riskLevel: 'low',
    requiresAllowlist: false,
    requiresFirstTimeConfirmation: false
  },
  {
    id: 'open_url',
    name: 'Mở trang web (HTTPS)',
    description: 'Mở liên kết trang web an toàn qua trình duyệt mặc định.',
    riskLevel: 'medium',
    requiresAllowlist: true,
    requiresFirstTimeConfirmation: true
  },
  {
    id: 'open_app',
    name: 'Mở ứng dụng Windows',
    description: 'Khởi chạy tệp thực thi ứng dụng (.exe) đã được cấp quyền trong allowlist.',
    riskLevel: 'medium',
    requiresAllowlist: true,
    requiresFirstTimeConfirmation: true
  }
]

/**
 * ActionRegistry — Điểm mở rộng cho FR-11 (Giai đoạn 2)
 * Lưu trữ danh mục hành động hệ thống kèm mức rủi ro để tái sử dụng khi mở rộng automation.
 */
export class ActionRegistry {
  private readonly actions = new Map<string, ActionDefinition>()

  constructor(initialActions: readonly ActionDefinition[] = DEFAULT_SYSTEM_ACTIONS) {
    for (const action of initialActions) {
      this.register(action)
    }
  }

  register(definition: ActionDefinition): void {
    const id = (definition.id || '').trim()
    if (!id) {
      throw new ValidationError('Mã hành động trong ActionRegistry không được để trống.')
    }
    this.actions.set(id, { ...definition, id })
  }

  get(id: string): ActionDefinition | null {
    return this.actions.get(id) ?? null
  }

  list(): ActionDefinition[] {
    return Array.from(this.actions.values())
  }

  getRiskLevel(id: string): ActionRiskLevel {
    return this.actions.get(id)?.riskLevel ?? 'high'
  }

  requiresConfirmation(id: string): boolean {
    const found = this.actions.get(id)
    if (!found) {
      return true
    }
    return found.requiresFirstTimeConfirmation || found.riskLevel === 'high'
  }
}
