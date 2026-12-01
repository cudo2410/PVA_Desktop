import type { ProfileItem, UpsertProfileItemInput } from '../models/ProfileItem'

export interface ProfileRepository {
  list(): Promise<ProfileItem[]>
  listEnabled(): Promise<ProfileItem[]>
  findById(id: number): Promise<ProfileItem | null>
  upsert(input: UpsertProfileItemInput): Promise<ProfileItem>
  setEnabled(id: number, enabled: boolean): Promise<ProfileItem | null>
  delete(id: number): Promise<boolean>
  clearAll(): Promise<number>
}
