import { type WorkflowRunWorkspaceEntity } from 'src/modules/workflow/common/standard-objects/workflow-run.workspace-entity';

// A database-event run carries the acting member in its trigger payload; a
// manually started run carries it on the run itself.
export const getUserPromptTargetWorkspaceMemberId = (
  workflowRun: Pick<WorkflowRunWorkspaceEntity, 'state' | 'createdBy'>,
): string | null => {
  const triggerResult = workflowRun.state?.stepInfos?.trigger?.result as
    | { workspaceMemberId?: string }
    | undefined;

  return (
    triggerResult?.workspaceMemberId ??
    workflowRun.createdBy?.workspaceMemberId ??
    null
  );
};
