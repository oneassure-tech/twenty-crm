import { StepStatus } from 'twenty-shared/workflow';

import { type WorkflowRunWorkspaceEntity } from 'src/modules/workflow/common/standard-objects/workflow-run.workspace-entity';
import { isWorkflowUserFormAction } from 'src/modules/workflow/workflow-executor/workflow-actions/user-form/guards/is-workflow-user-form-action.guard';
import { isWorkflowUserPromptAction } from 'src/modules/workflow/workflow-executor/workflow-actions/user-prompt/guards/is-workflow-user-prompt-action.guard';

export const hasPendingUserPromptStep = (
  workflowRun: Pick<WorkflowRunWorkspaceEntity, 'state'>,
): boolean => {
  const steps = workflowRun.state?.flow?.steps ?? [];
  const stepInfos = workflowRun.state?.stepInfos ?? {};

  return steps.some(
    (step) =>
      stepInfos[step.id]?.status === StepStatus.PENDING &&
      (isWorkflowUserPromptAction(step) || isWorkflowUserFormAction(step)),
  );
};
