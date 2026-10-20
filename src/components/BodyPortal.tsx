'use client';

import { createPortal } from 'react-dom';

/**
 * Renders overlays at the end of <body>. On iOS (installed PWA) fixed sheets nested in the
 * page can paint under the blurred bottom navigation regardless of z-index.
 * Sheets only open after a user action, so `document` exists whenever this renders open.
 */
export default function BodyPortal({ children }: { readonly children: React.ReactNode }): React.ReactElement {
  if (typeof document === 'undefined') return <>{children}</>;
  return createPortal(children, document.body);
}
