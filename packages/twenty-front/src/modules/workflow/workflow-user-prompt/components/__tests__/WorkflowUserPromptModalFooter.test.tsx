import { render, screen } from '@testing-library/react';
import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { SOURCE_LOCALE } from 'twenty-shared/translations';

import { WorkflowUserPromptModalFooter } from '@/workflow/workflow-user-prompt/components/WorkflowUserPromptModalFooter';
import { messages } from '~/locales/generated/en';

i18n.load({ [SOURCE_LOCALE]: messages });
i18n.activate(SOURCE_LOCALE);

const renderFooter = (isRequired: boolean) =>
  render(
    <I18nProvider i18n={i18n}>
      <WorkflowUserPromptModalFooter
        isRequired={isRequired}
        onClose={jest.fn()}
        onSave={jest.fn()}
        isSaveDisabled={false}
        isSaving={false}
        isClosing={false}
      />
    </I18nProvider>,
  );

describe('WorkflowUserPromptModalFooter', () => {
  it('should offer a way out when the question is optional', () => {
    renderFooter(false);

    expect(screen.getByText('Close')).toBeInTheDocument();
    expect(screen.getByText('Save')).toBeInTheDocument();
  });

  it('should offer no way out when the question is required', () => {
    renderFooter(true);

    expect(screen.queryByText('Close')).not.toBeInTheDocument();
    expect(screen.getByText('Save')).toBeInTheDocument();
  });
});
