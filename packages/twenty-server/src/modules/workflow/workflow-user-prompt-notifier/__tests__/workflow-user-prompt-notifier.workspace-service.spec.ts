import { isDefined } from 'twenty-shared/utils';

import { WorkflowUserPromptNotifierWorkspaceService } from 'src/modules/workflow/workflow-user-prompt-notifier/workflow-user-prompt-notifier.workspace-service';

const WORKSPACE_ID = '20202020-1c25-4d02-bf25-6aeccf7ea500';
const WORKSPACE_MEMBER_ID = '20202020-1c25-4d02-bf25-6aeccf7ea501';
const USER_ID = '20202020-1c25-4d02-bf25-6aeccf7ea502';
const USER_WORKSPACE_ID = '20202020-1c25-4d02-bf25-6aeccf7ea503';
const WORKFLOW_RUN_ID = '20202020-1c25-4d02-bf25-6aeccf7ea504';
const STEP_ID = '20202020-1c25-4d02-bf25-6aeccf7ea505';

const buildWorkflowRun = (workspaceMemberId: string | undefined) => ({
  id: WORKFLOW_RUN_ID,
  createdBy: isDefined(workspaceMemberId) ? { workspaceMemberId } : {},
  state: {
    flow: { steps: [] },
    stepInfos: {},
  },
});

const buildService = ({
  workspaceMember = { id: WORKSPACE_MEMBER_ID, userId: USER_ID },
  userWorkspace = { id: USER_WORKSPACE_ID },
  broadcast = jest.fn(),
}: {
  workspaceMember?: { id: string; userId: string } | null;
  userWorkspace?: { id: string } | null;
  broadcast?: jest.Mock;
} = {}) => {
  const workspaceMemberFindOne = jest.fn().mockResolvedValue(workspaceMember);
  const userWorkspaceFindOne = jest.fn().mockResolvedValue(userWorkspace);

  const globalWorkspaceOrmManager = {
    executeInWorkspaceContext: jest.fn(
      async (callback: () => Promise<unknown>) => callback(),
    ),
    getRepository: jest
      .fn()
      .mockResolvedValue({ findOne: workspaceMemberFindOne }),
  };

  const service = new WorkflowUserPromptNotifierWorkspaceService(
    // oxlint-disable-next-line typescript/no-explicit-any
    { broadcast } as any,
    // oxlint-disable-next-line typescript/no-explicit-any
    globalWorkspaceOrmManager as any,
    // oxlint-disable-next-line typescript/no-explicit-any
    { findOne: userWorkspaceFindOne } as any,
  );

  return { service, broadcast, userWorkspaceFindOne };
};

describe('WorkflowUserPromptNotifierWorkspaceService', () => {
  it('should send a pending prompt event only to the person it is addressed to', async () => {
    const { service, broadcast, userWorkspaceFindOne } = buildService();

    await service.notifyPromptPending({
      workspaceId: WORKSPACE_ID,
      // oxlint-disable-next-line typescript/no-explicit-any
      workflowRun: buildWorkflowRun(WORKSPACE_MEMBER_ID) as any,
      stepId: STEP_ID,
    });

    expect(userWorkspaceFindOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: USER_ID, workspaceId: WORKSPACE_ID },
      }),
    );
    expect(broadcast).toHaveBeenCalledWith({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          type: 'created',
          entityName: 'workflowUserPrompt',
          recordId: WORKFLOW_RUN_ID,
          recipientUserWorkspaceIds: [USER_WORKSPACE_ID],
          properties: {
            after: { workflowRunId: WORKFLOW_RUN_ID, stepId: STEP_ID },
          },
        },
      ],
    });
  });

  it('should send a resolved event when prompts can no longer be answered', async () => {
    const { service, broadcast } = buildService();

    await service.notifyPromptsResolved({
      workspaceId: WORKSPACE_ID,
      // oxlint-disable-next-line typescript/no-explicit-any
      workflowRun: buildWorkflowRun(WORKSPACE_MEMBER_ID) as any,
    });

    expect(broadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        events: [
          expect.objectContaining({
            type: 'deleted',
            recipientUserWorkspaceIds: [USER_WORKSPACE_ID],
          }),
        ],
      }),
    );
  });

  it('should send nothing when the run has no person to ask', async () => {
    const { service, broadcast } = buildService();

    await service.notifyPromptPending({
      workspaceId: WORKSPACE_ID,
      // oxlint-disable-next-line typescript/no-explicit-any
      workflowRun: buildWorkflowRun(undefined) as any,
      stepId: STEP_ID,
    });

    expect(broadcast).not.toHaveBeenCalled();
  });

  it('should send nothing when the member has no user workspace', async () => {
    const { service, broadcast } = buildService({ userWorkspace: null });

    await service.notifyPromptPending({
      workspaceId: WORKSPACE_ID,
      // oxlint-disable-next-line typescript/no-explicit-any
      workflowRun: buildWorkflowRun(WORKSPACE_MEMBER_ID) as any,
      stepId: STEP_ID,
    });

    expect(broadcast).not.toHaveBeenCalled();
  });

  it('should not fail the caller when broadcasting fails', async () => {
    const { service } = buildService({
      broadcast: jest.fn().mockRejectedValue(new Error('Redis is down')),
    });

    await expect(
      service.notifyPromptPending({
        workspaceId: WORKSPACE_ID,
        // oxlint-disable-next-line typescript/no-explicit-any
        workflowRun: buildWorkflowRun(WORKSPACE_MEMBER_ID) as any,
        stepId: STEP_ID,
      }),
    ).resolves.toBeUndefined();
  });
});
