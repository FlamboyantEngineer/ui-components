'use client';

import { useState } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import { PlainTextField } from '../text-field/plain-text-field.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';
import type { PdfPasswordRequest } from './use-pdf-document.js';

interface PdfViewerPasswordProps {
  request: PdfPasswordRequest;
}

/**
 * Asks for the password of a protected document. A password the engine turns down stays in the
 * field, marked incorrect until it is changed.
 */
export function PdfViewerPassword({ request }: PdfViewerPasswordProps) {
  const strings = useText(contentStrings);
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState<string | null>(null);
  const isRejected = request.failures > 0 && !request.isChecking;
  return (
    <form
      {...hooks.slot('password')}
      onSubmit={(event) => {
        event.preventDefault();
        if (request.isChecking) return;
        setSubmitted(password);
        request.submit(password);
      }}
    >
      <PlainTextField
        type="password"
        label={strings.password}
        description={strings.passwordRequired}
        value={password}
        // A password has no saved value to restore: whatever is typed counts as committed.
        tracksChanges={false}
        onChange={setPassword}
        validationMode="immediate"
        validate={(value) =>
          isRejected && value === submitted
            ? { severity: 'error', message: strings.passwordIncorrect }
            : null
        }
      />
      <Button type="submit" isPending={request.isChecking}>
        {strings.openDocument}
      </Button>
    </form>
  );
}
