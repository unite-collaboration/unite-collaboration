import { lazy, Suspense } from "react";

const Whole = lazy(() => import("./whole"));

/** Nothing flashes until the app is there. */
export const App = () => (
  <Suspense fallback={null}>
    <Whole />
  </Suspense>
);
