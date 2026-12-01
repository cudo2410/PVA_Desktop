import type { AllowlistEntry } from '../models/Allowlist'

export interface AllowlistRepository {
  loadAll(): Promise<AllowlistEntry[]>
  saveAll(entries: AllowlistEntry[]): Promise<void>
}
