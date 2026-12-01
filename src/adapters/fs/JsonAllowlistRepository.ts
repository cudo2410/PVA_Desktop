import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { dirname } from 'path'
import { isValidAllowlistKind } from '../../core/models/Allowlist'
import type { AllowlistEntry } from '../../core/models/Allowlist'
import type { AllowlistRepository } from '../../core/ports/AllowlistRepository'

export interface JsonAllowlistRepositoryOptions {
  userFilePath: string
  defaultFilePath?: string
}

const FALLBACK_ENTRIES: AllowlistEntry[] = [
  {
    id: 'google',
    name: 'Google',
    kind: 'url',
    target: 'https://www.google.com',
    aliases: ['google', 'google.com', 'gg'],
    enabled: true
  },
  {
    id: 'notepad',
    name: 'Notepad',
    kind: 'app',
    target: 'notepad.exe',
    aliases: ['notepad', 'sổ tay'],
    enabled: true
  }
]

function parseEntries(rawJson: string): AllowlistEntry[] {
  const parsed = JSON.parse(rawJson) as unknown
  const list = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { entries?: unknown }).entries)
      ? (parsed as { entries: unknown[] }).entries
      : []

  const result: AllowlistEntry[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    if (
      typeof rec.id !== 'string' ||
      typeof rec.name !== 'string' ||
      !isValidAllowlistKind(rec.kind) ||
      typeof rec.target !== 'string'
    ) {
      continue
    }
    const aliases = Array.isArray(rec.aliases)
      ? rec.aliases.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
      : [rec.name.toLowerCase()]
    const args = Array.isArray(rec.args)
      ? rec.args.filter((a): a is string => typeof a === 'string')
      : undefined

    result.push({
      id: rec.id,
      name: rec.name,
      kind: rec.kind,
      target: rec.target,
      ...(args && args.length > 0 ? { args } : {}),
      aliases,
      enabled: rec.enabled === undefined ? true : Boolean(rec.enabled)
    })
  }
  return result
}

export class JsonAllowlistRepository implements AllowlistRepository {
  private readonly userFilePath: string
  private readonly defaultFilePath?: string

  constructor(options: JsonAllowlistRepositoryOptions) {
    this.userFilePath = options.userFilePath
    this.defaultFilePath = options.defaultFilePath
  }

  getFilePath(): string {
    return this.userFilePath
  }

  async loadAll(): Promise<AllowlistEntry[]> {
    if (!existsSync(this.userFilePath)) {
      let initial = FALLBACK_ENTRIES
      if (this.defaultFilePath && existsSync(this.defaultFilePath)) {
        try {
          const defaultRaw = readFileSync(this.defaultFilePath, 'utf-8')
          const parsedDefault = parseEntries(defaultRaw)
          if (parsedDefault.length > 0) {
            initial = parsedDefault
          }
        } catch {
          // Dùng danh sách dự phòng an toàn nếu file mẫu bị lỗi
        }
      }
      await this.saveAll(initial)
      return initial.map((e) => ({ ...e, aliases: [...e.aliases] }))
    }

    try {
      const raw = readFileSync(this.userFilePath, 'utf-8')
      return parseEntries(raw)
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : String(err)
      throw new Error(`Không thể đọc file allowlist.json: ${detail}`, { cause: err })
    }
  }

  async saveAll(entries: AllowlistEntry[]): Promise<void> {
    const dir = dirname(this.userFilePath)
    mkdirSync(dir, { recursive: true })
    const tmpPath = `${this.userFilePath}.tmp`
    writeFileSync(tmpPath, JSON.stringify(entries, null, 2) + '\n', 'utf-8')
    renameSync(tmpPath, this.userFilePath)
  }
}
