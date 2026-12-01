export const workspace = 'identity' as const;

export {
  findAgentByIssuerSubject,
  findOrCreateAgent,
  isAgentInGroup,
  listAgents,
  listGroupsForAgent,
  type Agent,
  type AgentProfileInput,
  type AgentRole,
  type AgentSummary,
  type Group,
  type SqlClient,
} from './agents.ts';
