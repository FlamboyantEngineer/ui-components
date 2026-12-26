// A hook inside an `Activity` a test can hide and show, which stops its effects and keeps its state.

import { act, renderHook } from '@testing-library/react';
import { Activity, type ReactNode, useState } from 'react';

/** Renders `useHook` as `renderHook` does; `hide` hides or shows the `Activity` around it. */
export function renderInActivity<Result>(useHook: () => Result) {
  let setHidden: ((isHidden: boolean) => void) | undefined;
  function Wrapper({ children }: { children: ReactNode }) {
    const [isHidden, setIsHidden] = useState(false);
    setHidden = setIsHidden;
    return <Activity mode={isHidden ? 'hidden' : 'visible'}>{children}</Activity>;
  }
  const view = renderHook(useHook, { wrapper: Wrapper });
  return { ...view, hide: (isHidden: boolean) => act(() => setHidden?.(isHidden)) };
}
