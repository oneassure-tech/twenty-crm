import { StepStatus, WorkflowActionType } from 'twenty-shared/workflow';

import { WorkflowVersionStepException } from 'src/modules/workflow/common/exceptions/workflow-version-step.exception';
import { WorkflowUserPromptWorkspaceService } from 'src/modules/workflow/workflow-user-prompt/workflow-user-prompt.workspace-service';

const WORKSPACE_ID = '20202020-1c25-4d02-bf25-6aeccf7ea400';
const WORKSPACE_MEMBER_ID = '20202020-1c25-4d02-bf25-6aeccf7ea401';
const WORKFLOW_RUN_ID = '20202020-1c25-4d02-bf25-6aeccf7ea402';
const STEP_ID = '20202020-1c25-4d02-bf25-6aeccf7ea403';

const buildPromptStep = (isRequired: boolean) => ({
  id: STEP_ID,
  name: 'Ask User',
  type: WorkflowActionType.USER_PROMPT,
  valid: true,
  settings: {
    outputSchema: {},
    errorHandlingOptions: {
      retryOnFailure: { value: false },
      continueOnFailure: { value: false },
    },
    input: {
      question: 'Why is this lead not interested?',
      options: [
        { id: '20202020-0000-4000-8000-000000000001', label: 'Too expensive' },
      ],
      allowOtherOption: false,
      otherOptionLabel: 'Other',
      isRequired,
      objectName: 'lead',
      objectRecordId: '{{trigger.recordId}}',
      fieldName: 'notInterestedReason',
    },
  },
});

const buildService = (isRequired: boolean) => {
  const updateWorkflowRunStepInfo = jest.fn();
  const resume = jest.fn();
  const notifyPromptsResolved = jest.fn();

  const workflowRunWorkspaceService = {
    getWorkflowRunOrFail: jest.fn().mockResolvedValue({
      id: WORKFLOW_RUN_ID,
      createdBy: { workspaceMemberId: WORKSPACE_MEMBER_ID },
      state: {
        flow: { steps: [buildPromptStep(isRequired)] },
        stepInfos: { [STEP_ID]: { status: StepStatus.PENDING } },
      },
    }),
    updateWorkflowRunStepInfo,
  };

  const service = new WorkflowUserPromptWorkspaceService(
    // oxlint-disable-next-line typescript/no-explicit-any
    {} as any,
    // oxlint-disable-next-line typescript/no-explicit-any
    workflowRunWorkspaceService as any,
    // oxlint-disable-next-line typescript/no-explicit-any
    { resume } as any,
    // oxlint-disable-next-line typescript/no-explicit-any
    {} as any,
    // oxlint-disable-next-line typescript/no-explicit-any
    {} as any,
    // oxlint-disable-next-line typescript/no-explicit-any
    { notifyPromptsResolved } as any,
  );

  return { service, updateWorkflowRunStepInfo, resume, notifyPromptsResolved };
};

const skipArgs = {
  workspaceId: WORKSPACE_ID,
  workspaceMemberId: WORKSPACE_MEMBER_ID,
  workflowRunId: WORKFLOW_RUN_ID,
  stepId: STEP_ID,
};

describe('WorkflowUserPromptWorkspaceService', () => {
  describe('skipUserPrompt', () => {
    it('should refuse to skip a required question', async () => {
      const { service, updateWorkflowRunStepInfo, resume, notifyPromptsResolved } =
        buildService(true);

      await expect(service.skipUserPrompt(skipArgs)).rejects.toThrow(
        WorkflowVersionStepException,
      );

      // The step stays pending: closing it must not be reachable any other way.
      expect(updateWorkflowRunStepInfo).not.toHaveBeenCalled();
      expect(resume).not.toHaveBeenCalled();
      expect(notifyPromptsResolved).not.toHaveBeenCalled();
    });

    it('should skip an optional question', async () => {
      const { service, updateWorkflowRunStepInfo, resume, notifyPromptsResolved } =
        buildService(false);

      await expect(service.skipUserPrompt(skipArgs)).resolves.toEqual({
        success: true,
      });

      expect(updateWorkflowRunStepInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          stepId: STEP_ID,
          stepInfo: { status: StepStatus.SKIPPED },
        }),
      );
      expect(resume).toHaveBeenCalled();
      // Other open tabs of the same person must learn the question is gone.
      expect(notifyPromptsResolved).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceId: WORKSPACE_ID,
          workflowRun: expect.objectContaining({ id: WORKFLOW_RUN_ID }),
        }),
      );
    });
  });
});
