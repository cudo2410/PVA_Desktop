export type ActionRiskLevel = 'low' | 'medium' | 'high'

export type SystemActionId = 'create_task' | 'set_reminder' | 'open_url' | 'open_app'

export interface ActionDefinition {
  id: string
  name: string
  description: string
  riskLevel: ActionRiskLevel
  requiresAllowlist: boolean
  requiresFirstTimeConfirmation: boolean
}
