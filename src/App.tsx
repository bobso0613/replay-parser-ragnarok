import { lazy, Suspense } from 'react';

import AppRouter from '@/routes/AppRouter';

const StarfieldWarpBackground = lazy(() => import('@/components/StarfieldWarpBackground'));

/**
 * Application root component.
 *
 * Mounts the lazy-loaded starfield behind {@link AppRouter}, which keeps route
 * selection isolated while allowing the application shell to share the
 * animated background.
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
