import { type BroadcastEntityName } from '@/browser-event/types/BroadcastEntityName';

// Sent by the server over the event stream, only to the person concerned,
// whenever their pending prompts change.
export const WORKFLOW_USER_PROMPT_BROADCAST_ENTITY_NAME: BroadcastEntityName =
  'workflowUserPrompt';
