import { lazy, Suspense } from 'react';

import AppRouter from '@/routes/AppRouter';

const StarfieldWarpBackground = lazy(() => import('@/components/StarfieldWarpBackground'));

/**
 * Application root component.
 *
 * A thin wrapper that mounts {@link AppRouter} so that the router is the
 * single child of the React tree. Having this indirection makes it easy to
 * swap the router implementation (e.g. for tests) without touching `main.tsx`.
 */
const App = () => {
  return (
    <>
      <Suspense fallback={null}>
        <StarfieldWarpBackground />
      </Suspense>
      <div className="relative z-10 min-h-screen">
        <AppRouter />
      </div>
    </>
  );
};

export default App;
