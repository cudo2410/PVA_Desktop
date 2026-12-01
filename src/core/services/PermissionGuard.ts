import {
  normalizeAllowlistEntryInput,
  validateAllowlistAppPath,
  validateAllowlistUrl
} from '../models/Allowlist'
import type { AllowlistEntry, UpsertAllowlistEntryInput } from '../models/Allowlist'
import type { ActionRiskLevel } from '../models/SystemAction'
import { ValidationError } from '../models/ModelError'
import type { AllowlistRepository } from '../ports/AllowlistRepository'
import type { SettingsRepository } from '../ports/SettingsRepository'
import type { TargetLauncher } from '../ports/TargetLauncher'
import { ActionRegistry } from './ActionRegistry'

export const CONFIRMED_ALLOWLIST_KEY = 'confirmed_allowlist_targets'

export type AllowlistEntryWithStatus = AllowlistEntry & { confirmed: boolean }

export type PermissionDenialCode = 'NOT_IN_ALLOWLIST' | 'ENTRY_DISABLED' | 'UNSAFE_TARGET'

export type PermissionOpenResult =
  | {
      status: 'denied'
      code: PermissionDenialCode
      reason: string
    }
  | {
      status: 'needs_confirmation'
      entry: AllowlistEntry
      riskLevel: ActionRiskLevel
      message: string
    }
  | {
      status: 'executed'
      entry: AllowlistEntry
      message: string
    }
  | {
      status: 'execution_failed'
      entry: AllowlistEntry
      reason: string
    }

const UNSAFE_QUERY_SCHEME_REGEX = /^(?:http:|file:|javascript:|data:|vbscript:|ms-settings:|cmd:)/i
const UNSAFE_QUERY_EXT_REGEX = /\.(?:bat|cmd|ps1|vbs|js|jse|wsf|msi)\b/i

function cleanTargetQuery(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:ứng\s+dụng|phần\s+mềm|trình\s+duyệt|trang\s+web|trang|website|app)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeForMatch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '')
}

function extractUrlHost(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

function extractExeBaseName(targetPath: string): string {
  const parts = targetPath.split(/[\\/]/)
  const file = (parts[parts.length - 1] || '').toLowerCase()
  return file.endsWith('.exe') ? file.slice(0, -4) : file
}

export interface PermissionGuardDeps {
  allowlistRepository: AllowlistRepository
  settingsRepository: SettingsRepository
  launcher: TargetLauncher
  actionRegistry?: ActionRegistry
}

export class PermissionGuard {
  private readonly allowlistRepository: AllowlistRepository
  private readonly settingsRepository: SettingsRepository
  private readonly launcher: TargetLauncher
  private readonly actionRegistry: ActionRegistry

  constructor(deps: PermissionGuardDeps) {
    this.allowlistRepository = deps.allowlistRepository
    this.settingsRepository = deps.settingsRepository
    this.launcher = deps.launcher
    this.actionRegistry = deps.actionRegistry ?? new ActionRegistry()
  }

  private async getConfirmedSet(): Promise<Set<string>> {
    const raw = await this.settingsRepository.get(CONFIRMED_ALLOWLIST_KEY)
    if (!raw) return new Set()
    try {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((item): item is string => typeof item === 'string'))
      }
    } catch {
      // ignore corrupted confirmation JSON and start clean
    }
    return new Set()
  }

  private async saveConfirmedSet(confirmed: Set<string>): Promise<void> {
    await this.settingsRepository.set(
      CONFIRMED_ALLOWLIST_KEY,
      JSON.stringify(Array.from(confirmed))
    )
  }

  async listEntries(): Promise<AllowlistEntryWithStatus[]> {
    const [entries, confirmed] = await Promise.all([
      this.allowlistRepository.loadAll(),
      this.getConfirmedSet()
    ])
    return entries.map((entry) => ({
      ...entry,
      aliases: [...entry.aliases],
      ...(entry.args ? { args: [...entry.args] } : {}),
      confirmed: confirmed.has(entry.id)
    }))
  }

  async upsertEntry(input: UpsertAllowlistEntryInput): Promise<AllowlistEntryWithStatus> {
    const normalized = normalizeAllowlistEntryInput(input)
    const [entries, confirmed] = await Promise.all([
      this.allowlistRepository.loadAll(),
      this.getConfirmedSet()
    ])

    const existingIdx = entries.findIndex((e) => e.id === normalized.id)
    if (existingIdx !== -1) {
      const prev = entries[existingIdx]
      const targetChanged =
        prev.kind !== normalized.kind ||
        prev.target !== normalized.target ||
        JSON.stringify(prev.args ?? []) !== JSON.stringify(normalized.args ?? [])

      if (targetChanged && confirmed.has(normalized.id)) {
        confirmed.delete(normalized.id)
        await this.saveConfirmedSet(confirmed)
      }
      entries[existingIdx] = normalized
    } else {
      entries.push(normalized)
    }

    await this.allowlistRepository.saveAll(entries)
    return {
      ...normalized,
      confirmed: confirmed.has(normalized.id)
    }
  }

  async deleteEntry(id: string): Promise<boolean> {
    const trimmedId = (id || '').trim()
    if (!trimmedId) {
      throw new ValidationError('Mã mục allowlist không hợp lệ.')
    }

    const [entries, confirmed] = await Promise.all([
      this.allowlistRepository.loadAll(),
      this.getConfirmedSet()
    ])

    const nextEntries = entries.filter((e) => e.id !== trimmedId)
    if (nextEntries.length === entries.length) {
      return false
    }

    await this.allowlistRepository.saveAll(nextEntries)
    if (confirmed.has(trimmedId)) {
      confirmed.delete(trimmedId)
      await this.saveConfirmedSet(confirmed)
    }
    return true
  }

  async resetConfirmations(): Promise<void> {
    await this.saveConfirmedSet(new Set())
  }

  async findMatchingEntry(rawQuery: string): Promise<AllowlistEntry | null> {
    const cleaned = cleanTargetQuery(rawQuery)
    if (!cleaned) return null

    const lowerQuery = cleaned.toLowerCase()
    const normQuery = normalizeForMatch(cleaned)
    const entries = await this.allowlistRepository.loadAll()

    for (const entry of entries) {
      if (entry.id.toLowerCase() === lowerQuery) return entry
      if (entry.name.toLowerCase() === lowerQuery) return entry
      if (
        entry.aliases.some(
          (a) => a.toLowerCase() === lowerQuery || normalizeForMatch(a) === normQuery
        )
      ) {
        return entry
      }
      if (entry.kind === 'url') {
        const host = extractUrlHost(entry.target)
        if (host && (host === normQuery || normalizeForMatch(entry.target) === normQuery)) {
          return entry
        }
      } else {
        const exeBase = extractExeBaseName(entry.target)
        if (exeBase && (exeBase === lowerQuery || `${exeBase}.exe` === lowerQuery)) {
          return entry
        }
      }
    }

    return null
  }

  private validateEntrySafety(entry: AllowlistEntry): string | null {
    try {
      if (entry.kind === 'url') {
        validateAllowlistUrl(entry.target)
      } else {
        validateAllowlistAppPath(entry.target)
      }
      return null
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Đích mở không đáp ứng tiêu chuẩn an toàn.'
    }
  }

  private async executeEntry(entry: AllowlistEntry): Promise<PermissionOpenResult> {
    try {
      if (entry.kind === 'url') {
        await this.launcher.openUrl(entry.target)
        return {
          status: 'executed',
          entry,
          message: `Đã mở trang web "${entry.name}" (${entry.target}).`
        }
      }

      await this.launcher.launchApp(entry.target, entry.args)
      return {
        status: 'executed',
        entry,
        message: `Đã mở ứng dụng "${entry.name}".`
      }
    } catch (err: unknown) {
      return {
        status: 'execution_failed',
        entry,
        reason: err instanceof Error ? err.message : 'Hệ điều hành không thể thực hiện thao tác mở.'
      }
    }
  }

  async requestOpen(targetQuery: string): Promise<PermissionOpenResult> {
    const cleaned = cleanTargetQuery(targetQuery || '')
    if (!cleaned) {
      return {
        status: 'denied',
        code: 'NOT_IN_ALLOWLIST',
        reason: 'Không xác định được ứng dụng hoặc website cần mở.'
      }
    }

    if (UNSAFE_QUERY_SCHEME_REGEX.test(cleaned) || UNSAFE_QUERY_EXT_REGEX.test(cleaned)) {
      return {
        status: 'denied',
        code: 'UNSAFE_TARGET',
        reason: `Từ chối mở "${cleaned}": chỉ hỗ trợ website HTTPS (https://) và ứng dụng Windows (.exe) trong danh sách cho phép.`
      }
    }

    const entry = await this.findMatchingEntry(cleaned)
    if (!entry) {
      return {
        status: 'denied',
        code: 'NOT_IN_ALLOWLIST',
        reason: `Từ chối mở "${cleaned}": mục này không nằm trong danh sách cho phép (allowlist.json).`
      }
    }

    if (!entry.enabled) {
      return {
        status: 'denied',
        code: 'ENTRY_DISABLED',
        reason: `Mục "${entry.name}" hiện đang bị tắt trong danh sách cho phép.`
      }
    }

    const safetyError = this.validateEntrySafety(entry)
    if (safetyError) {
      return {
        status: 'denied',
        code: 'UNSAFE_TARGET',
        reason: safetyError
      }
    }

    const actionId = entry.kind === 'url' ? 'open_url' : 'open_app'
    const needsFirstTimeConfirm = this.actionRegistry.requiresConfirmation(actionId)
    const confirmed = await this.getConfirmedSet()

    if (needsFirstTimeConfirm && !confirmed.has(entry.id)) {
      return {
        status: 'needs_confirmation',
        entry,
        riskLevel: this.actionRegistry.getRiskLevel(actionId),
        message: `Đây là lần đầu bạn mở "${entry.name}" (${entry.target}). Vui lòng xác nhận để tiếp tục.`
      }
    }

    return await this.executeEntry(entry)
  }

  async confirmAndOpen(
    entryId: string,
    rememberConfirmation = true
  ): Promise<PermissionOpenResult> {
    const entries = await this.allowlistRepository.loadAll()
    const entry = entries.find((e) => e.id === entryId)

    if (!entry) {
      return {
        status: 'denied',
        code: 'NOT_IN_ALLOWLIST',
        reason: 'Mục yêu cầu xác nhận không còn tồn tại trong allowlist.'
      }
    }

    if (!entry.enabled) {
      return {
        status: 'denied',
        code: 'ENTRY_DISABLED',
        reason: `Mục "${entry.name}" hiện đang bị tắt trong allowlist.`
      }
    }

    const safetyError = this.validateEntrySafety(entry)
    if (safetyError) {
      return {
        status: 'denied',
        code: 'UNSAFE_TARGET',
        reason: safetyError
      }
    }

    const result = await this.executeEntry(entry)
    if (result.status === 'executed' && rememberConfirmation) {
      const confirmed = await this.getConfirmedSet()
      confirmed.add(entry.id)
      await this.saveConfirmedSet(confirmed)
    }
    return result
  }
}
