import { type ComponentType, lazy, Suspense, useEffect, useState } from "react";

/** The parts of the app on this website. Each is loaded when somebody gets near it. */
const pieces = {
  automation: lazy(() => import("./pieces/automation")),
  comments: lazy(() => import("./pieces/comments")),
  coverage: lazy(() =>
    import("./pieces/finances").then(({ CoveragePiece }) => ({ default: CoveragePiece })),
  ),
  months: lazy(() =>
    import("./pieces/finances").then(({ MonthsPiece }) => ({ default: MonthsPiece })),
  ),
  income: lazy(() =>
    import("./pieces/finances").then(({ IncomePiece }) => ({ default: IncomePiece })),
  ),
  messages: lazy(() => import("./pieces/messages")),
  offline: lazy(() => import("./pieces/offline")),
  pipeline: lazy(() => import("./pieces/pipeline")),
  projects: lazy(() => import("./pieces/projects")),
  proposal: lazy(() => import("./pieces/proposal")),
  record: lazy(() => import("./pieces/record")),
  worth: lazy(() => import("./pieces/numbers").then(({ WorthPiece }) => ({ default: WorthPiece }))),
} satisfies Record<string, ComponentType>;

export type PieceName = keyof typeof pieces;

/** Something has to be there for the browser to notice when somebody gets near it. */
const Placeholder = () => (
  <div aria-hidden="true" className="h-full p-4">
    <div className="h-full animate-pulse rounded-2xl bg-muted/50 motion-reduce:animate-none" />
  </div>
);

/** They need a browser, so the page is built without them. */
export function Demo({ piece }: { piece: PieceName }) {
  const [isInBrowser, setIsInBrowser] = useState(false);
  useEffect(() => setIsInBrowser(true), []);
  const Piece = pieces[piece];
  const placeholder = piece === "record" ? null : <Placeholder />;
  return isInBrowser ? (
    <Suspense fallback={placeholder}>
      <Piece />
    </Suspense>
  ) : (
    placeholder
  );
}
