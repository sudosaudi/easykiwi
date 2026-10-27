import type { ReactNode } from "react";

/**
 * A plain, accessible disclosure.
 *
 * Native <details> gives us keyboard support and screen-reader behaviour for
 * free, and keeps the technical explanation out of the way until someone
 * asks for it.
 */
export function Explain({
  summary,
  children,
}: {
  summary: string;
  children: ReactNode;
}) {
  return (
    <details className="explain">
      <summary>{summary}</summary>
      <div className="explain-body">{children}</div>
    </details>
  );
}
