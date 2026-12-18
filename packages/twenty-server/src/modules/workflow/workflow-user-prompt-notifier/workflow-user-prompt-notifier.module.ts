import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UserWorkspaceEntity } from 'src/engine/core-modules/user-workspace/user-workspace.entity';
import { WorkflowUserPromptNotifierWorkspaceService } from 'src/modules/workflow/workflow-user-prompt-notifier/workflow-user-prompt-notifier.workspace-service';

// Kept free of workflow module imports so the executor and the workflow run
// module can both import it without a circular dependency. The broadcaster
// and the workspace ORM come from global modules.
@Module({
  imports: [TypeOrmModule.forFeature([UserWorkspaceEntity])],
  providers: [WorkflowUserPromptNotifierWorkspaceService],
  exports: [WorkflowUserPromptNotifierWorkspaceService],
})
export class WorkflowUserPromptNotifierModule {}
