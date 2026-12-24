import { useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastProvider } from './components/ui/ToastProvider';
import { KidsApp } from './apps/kids/KidsApp';
import { ParentApp } from './apps/parent/ParentApp';
import { AdminApp } from './apps/admin/AdminApp';
import { PortalLauncher, PortalRoute } from './apps/launcher/PortalLauncher';

function detectInitialRoute(): PortalRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  const path = window.location.pathname.replace(/^\/+/, '').toLowerCase();
  const candidate = hash || path;
  if (candidate.startsWith('kids')) return 'kids';
  if (candidate.startsWith('parent')) return 'parent';
  if (candidate.startsWith('admin')) return 'admin';
  return 'launcher';
}

export default function App() {
  const [route, setRoute] = useState<PortalRoute>(detectInitialRoute);

  useEffect(() => {
    const onHashOrPop = () => setRoute(detectInitialRoute());
    window.addEventListener('hashchange', onHashOrPop);
    window.addEventListener('popstate', onHashOrPop);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      window.removeEventListener('popstate', onHashOrPop);
    };
  }, []);

  const navigate = (next: PortalRoute) => {
    window.location.hash = next === 'launcher' ? '' : `/${next}`;
    setRoute(next);
  };

  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          {route === 'kids' && <KidsApp />}
          {route === 'parent' && <ParentApp onExitToLauncher={() => navigate('launcher')} />}
          {route === 'admin' && <AdminApp onExitToLauncher={() => navigate('launcher')} />}
          {route === 'launcher' && <PortalLauncher onOpenPortal={navigate} />}
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
