import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { useListenToMetadataOperationBrowserEvent } from '@/browser-event/hooks/useListenToMetadataOperationBrowserEvent';
import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { sseEventStreamReadyState } from '@/sse-db-event/states/sseEventStreamReadyState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { WORKFLOW_USER_PROMPT_BROADCAST_ENTITY_NAME } from '@/workflow/workflow-user-prompt/constants/WorkflowUserPromptBroadcastEntityName';
import { PENDING_USER_PROMPTS } from '@/workflow/workflow-user-prompt/graphql/queries/pendingUserPrompts';
import { type PendingUserPrompt } from '@/workflow/workflow-user-prompt/types/PendingUserPrompt';
import { useQuery } from '@apollo/client/react';
import { useCallback, useEffect, useRef } from 'react';
import { isDefined } from 'twenty-shared/utils';

type PendingUserPromptsQueryResult = {
  pendingUserPrompts: PendingUserPrompt[];
};

// No polling. The pending prompts are fetched:
// - once on load, so a question asked while the person was away comes back
//   on reload or login and a required one still cannot be escaped;
// - when the server says they changed, over the event stream every open tab
//   already holds;
// - when that stream (re)connects, because events sent while it was down
//   are not replayed.
export const usePendingUserPrompts = () => {
  const apolloCoreClient = useApolloCoreClient();
  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);
  const isSseEventStreamReady = useAtomStateValue(sseEventStreamReadyState);

  const isQueryActive = isDefined(currentWorkspaceMember);

  const { data, refetch } = useQuery<PendingUserPromptsQueryResult>(
    PENDING_USER_PROMPTS,
    {
      client: apolloCoreClient,
      skip: !isQueryActive,
      fetchPolicy: 'network-only',
    },
  );

  const refetchPendingUserPrompts = useCallback(() => {
    if (!isQueryActive) {
      return;
    }

    void refetch();
  }, [isQueryActive, refetch]);

  useListenToMetadataOperationBrowserEvent({
    metadataName: WORKFLOW_USER_PROMPT_BROADCAST_ENTITY_NAME,
    onMetadataOperationBrowserEvent: refetchPendingUserPrompts,
  });

  // Starts from the current value so mounting on an already connected stream
  // does not refetch on top of the query's own first fetch.
  const wasSseEventStreamReadyRef = useRef(isSseEventStreamReady);

  useEffect(() => {
    const hasStreamJustConnected =
      isSseEventStreamReady && !wasSseEventStreamReadyRef.current;

    wasSseEventStreamReadyRef.current = isSseEventStreamReady;

    if (hasStreamJustConnected) {
      refetchPendingUserPrompts();
    }
  }, [isSseEventStreamReady, refetchPendingUserPrompts]);

  return {
    pendingUserPrompts: data?.pendingUserPrompts ?? [],
    refetchPendingUserPrompts,
  };
};
