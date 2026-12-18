import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { dispatchMetadataOperationBrowserEvent } from '@/browser-event/utils/dispatchMetadataOperationBrowserEvent';
import { sseEventStreamReadyState } from '@/sse-db-event/states/sseEventStreamReadyState';
import { usePendingUserPrompts } from '@/workflow/workflow-user-prompt/hooks/usePendingUserPrompts';
import { useQuery } from '@apollo/client/react';
import { act, renderHook } from '@testing-library/react';
import { createStore, Provider as JotaiProvider } from 'jotai';
import { type ReactNode } from 'react';

jest.mock('@apollo/client/react', () => ({
  useQuery: jest.fn(),
}));

jest.mock('@/object-metadata/hooks/useApolloCoreClient', () => ({
  useApolloCoreClient: () => ({}),
}));

const mockUseQuery = useQuery as jest.Mock;

const WORKSPACE_MEMBER = { id: '20202020-1c25-4d02-bf25-6aeccf7ea600' };

const renderPendingUserPrompts = ({
  isSseEventStreamReady,
}: {
  isSseEventStreamReady: boolean;
}) => {
  const store = createStore();

  store.set(currentWorkspaceMemberState.atom, WORKSPACE_MEMBER as never);
  store.set(sseEventStreamReadyState.atom, isSseEventStreamReady);

  const wrapper = ({ children }: { children: ReactNode }) => (
    <JotaiProvider store={store}>{children}</JotaiProvider>
  );

  const rendered = renderHook(() => usePendingUserPrompts(), { wrapper });

  return { ...rendered, store };
};

describe('usePendingUserPrompts', () => {
  const refetch = jest.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseQuery.mockReturnValue({
      data: { pendingUserPrompts: [] },
      refetch,
    });
  });

  it('should not poll the server for pending prompts', () => {
    renderPendingUserPrompts({ isSseEventStreamReady: true });

    const queryOptions = mockUseQuery.mock.calls[0][1];

    expect(queryOptions.pollInterval).toBeUndefined();
    expect(queryOptions.skip).toBe(false);
  });

  it('should refetch when the server says the pending prompts changed', () => {
    renderPendingUserPrompts({ isSseEventStreamReady: true });

    act(() => {
      dispatchMetadataOperationBrowserEvent({
        metadataName: 'workflowUserPrompt',
        operation: {
          type: 'create',
          createdRecord: { workflowRunId: 'run', stepId: 'step' },
        },
      });
    });

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('should ignore events about other entities', () => {
    renderPendingUserPrompts({ isSseEventStreamReady: true });

    act(() => {
      dispatchMetadataOperationBrowserEvent({
        metadataName: 'agentChatThread',
        operation: { type: 'delete', deletedRecordId: 'thread' },
      });
    });

    expect(refetch).not.toHaveBeenCalled();
  });

  it('should not refetch on mount when the event stream is already connected', () => {
    renderPendingUserPrompts({ isSseEventStreamReady: true });

    expect(refetch).not.toHaveBeenCalled();
  });

  it('should refetch once when the event stream reconnects', () => {
    const { store } = renderPendingUserPrompts({
      isSseEventStreamReady: true,
    });

    act(() => {
      store.set(sseEventStreamReadyState.atom, false);
    });

    expect(refetch).not.toHaveBeenCalled();

    act(() => {
      store.set(sseEventStreamReadyState.atom, true);
    });

    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
