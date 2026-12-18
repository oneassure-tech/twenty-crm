import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { isDefined } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { UserWorkspaceEntity } from 'src/engine/core-modules/user-workspace/user-workspace.entity';
import { WorkspaceEventBroadcaster } from 'src/engine/subscriptions/workspace-event-broadcaster/workspace-event-broadcaster.service';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { type WorkflowRunWorkspaceEntity } from 'src/modules/workflow/common/standard-objects/workflow-run.workspace-entity';
import { WORKFLOW_USER_PROMPT_BROADCAST_ENTITY_NAME } from 'src/modules/workflow/workflow-user-prompt/constants/workflow-user-prompt-broadcast-entity-name.constant';
import { getUserPromptTargetWorkspaceMemberId } from 'src/modules/workflow/workflow-user-prompt/utils/get-user-prompt-target-workspace-member-id.util';
import { type WorkspaceMemberWorkspaceEntity } from 'src/modules/workspace-member/standard-objects/workspace-member.workspace-entity';

type NotifiableWorkflowRun = Pick<
  WorkflowRunWorkspaceEntity,
  'id' | 'state' | 'createdBy'
>;

// Tells the browser of the person a prompt is addressed to that their pending
// prompts changed, over the event stream each open tab already holds. This
// replaces the browser asking the server for pending prompts on a timer.
//
// Lives in its own module because the workflow executor and the workflow run
// service both call it, and the prompt module itself depends on them.
@Injectable()
export class WorkflowUserPromptNotifierWorkspaceService {
  private readonly logger = new Logger(
    WorkflowUserPromptNotifierWorkspaceService.name,
  );

  constructor(
    private readonly workspaceEventBroadcaster: WorkspaceEventBroadcaster,
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    @InjectRepository(UserWorkspaceEntity)
    private readonly userWorkspaceRepository: Repository<UserWorkspaceEntity>,
  ) {}

  async notifyPromptPending({
    workspaceId,
    workflowRun,
    stepId,
  }: {
    workspaceId: string;
    workflowRun: NotifiableWorkflowRun;
    stepId: string;
  }): Promise<void> {
    await this.notifyTargetMember({
      workspaceId,
      workflowRun,
      type: 'created',
      after: { workflowRunId: workflowRun.id, stepId },
    });
  }

  // Sent once a prompt can no longer be answered: answered, skipped, or its run
  // ended. Lets other open tabs of the same person close the form.
  async notifyPromptsResolved({
    workspaceId,
    workflowRun,
  }: {
    workspaceId: string;
    workflowRun: NotifiableWorkflowRun;
  }): Promise<void> {
    await this.notifyTargetMember({
      workspaceId,
      workflowRun,
      type: 'deleted',
    });
  }

  // A failed notification must never fail the workflow step or the answer
  // that triggered it: the browser still catches up on its next load or
  // reconnect, so this only logs.
  private async notifyTargetMember({
    workspaceId,
    workflowRun,
    type,
    after,
  }: {
    workspaceId: string;
    workflowRun: NotifiableWorkflowRun;
    type: 'created' | 'deleted';
    after?: Record<string, unknown>;
  }): Promise<void> {
    try {
      const workspaceMemberId =
        getUserPromptTargetWorkspaceMemberId(workflowRun);

      if (!isDefined(workspaceMemberId)) {
        return;
      }

      const userWorkspaceId = await this.findUserWorkspaceId({
        workspaceId,
        workspaceMemberId,
      });

      if (!isDefined(userWorkspaceId)) {
        return;
      }

      await this.workspaceEventBroadcaster.broadcast({
        workspaceId,
        events: [
          {
            type,
            entityName: WORKFLOW_USER_PROMPT_BROADCAST_ENTITY_NAME,
            recordId: workflowRun.id,
            recipientUserWorkspaceIds: [userWorkspaceId],
            properties: isDefined(after) ? { after } : {},
          },
        ],
      });
    } catch (error) {
      this.logger.warn(
        `Failed to notify workflow user prompt change for run ${workflowRun.id} in workspace ${workspaceId}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  // The event stream is keyed by user workspace, while a prompt is addressed
  // to a workspace member, so translate member -> user -> user workspace.
  private async findUserWorkspaceId({
    workspaceId,
    workspaceMemberId,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
  }): Promise<string | null> {
    const workspaceMember =
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          const workspaceMemberRepository =
            await this.globalWorkspaceOrmManager.getRepository<WorkspaceMemberWorkspaceEntity>(
              workspaceId,
              'workspaceMember',
              { shouldBypassPermissionChecks: true },
            );

          return workspaceMemberRepository.findOne({
            where: { id: workspaceMemberId },
            select: { id: true, userId: true },
          });
        },
        buildSystemAuthContext(workspaceId),
      );

    if (!isDefined(workspaceMember?.userId)) {
      return null;
    }

    const userWorkspace = await this.userWorkspaceRepository.findOne({
      where: { userId: workspaceMember.userId, workspaceId },
      select: { id: true },
    });

    return userWorkspace?.id ?? null;
  }
}
