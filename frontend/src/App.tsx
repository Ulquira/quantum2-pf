// Etiqueta: Enrutador raiz con Code Splitting (React.lazy) separando Web Admin y APK Movil
import React, { Suspense, lazy, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Sidebar } from './components/layout/Sidebar';
import type { SesionUsuario } from './features/auth/types/auth.types';
import { queryClient } from './lib/queryClient';

const LoginView = lazy(() =>
  import('./features/auth/components/LoginView').then((m) => ({ default: m.LoginView }))
);
const TecnicoApkView = lazy(() =>
  import('./features/tecnico-apk/components/TecnicoApkView').then((m) => ({
    default: m.TecnicoApkView,
  }))
);
const ClientesView = lazy(() =>
  import('./features/clientes/components/ClientesView').then((m) => ({ default: m.ClientesView }))
);
const OperacionesView = lazy(() =>
  import('./features/operaciones/components/OperacionesView').then((m) => ({
    default: m.OperacionesView,
  }))
);
const UsuariosView = lazy(() =>
  import('./features/usuarios/components/UsuariosView').then((m) => ({ default: m.UsuariosView }))
);
const ConfiguracionView = lazy(() =>
  import('./features/configuracion/components/ConfiguracionView').then((m) => ({
    default: m.ConfiguracionView,
  }))
);
const ZonasConfigView = lazy(() =>
  import('./features/configuracion/components/ZonasConfigView').then((m) => ({
    default: m.ZonasConfigView,
  }))
);
const TicketsView = lazy(() =>
  import('./features/tickets/components/TicketsView').then((m) => ({
    default: m.TicketsView,
  }))
);

const STORAGE_KEY = 'pf_sesion_activa';

const LoaderVista: React.FC = () => (
  <div className="flex items-center justify-center min-h-[40vh] text-xs font-medium text-slate-400">
    Cargando módulo...
  </div>
);

export const App: React.FC = () => {
  const navigate = useNavigate();
  const [sesion, setSesion] = useState<SesionUsuario | null>(() => {
    try {
      const guardado = localStorage.getItem(STORAGE_KEY);
      return guardado ? (JSON.parse(guardado) as SesionUsuario) : null;
    } catch {
      return null;
    }
  });

  const manejarLogin = (user: SesionUsuario) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    setSesion(user);
    if (user.rol === 'TECNICO') navigate('/apk', { replace: true });
    else if (user.rol === 'PARTNER') navigate('/operaciones', { replace: true });
    else if (user.rol === 'ATC') navigate('/tickets?vista=PLANTA', { replace: true });
    else if (user.rol === 'AT') navigate('/tickets?vista=AT', { replace: true });
    else navigate('/clientes', { replace: true });
  };

  const cerrarSesion = () => {
    localStorage.removeItem(STORAGE_KEY);
    queryClient.clear();
    setSesion(null);
    navigate('/', { replace: true });
  };

  if (!sesion) {
    return (
      <Suspense fallback={<LoaderVista />}>
        <LoginView onLoginSuccess={manejarLogin} />
      </Suspense>
    );
  }

  if (sesion.rol === 'TECNICO') {
    return (
      <Suspense fallback={<LoaderVista />}>
        <TecnicoApkView usuario={sesion} onLogout={cerrarSesion} />
      </Suspense>
    );
  }

  const rutaPorDefecto =
    sesion.rol === 'PARTNER'
      ? '/operaciones'
      : sesion.rol === 'ATC'
      ? '/tickets?vista=PLANTA'
      : sesion.rol === 'AT'
      ? '/tickets?vista=AT'
      : '/clientes';

  return (
    <div className="flex w-full min-h-screen bg-[#F6F7F9] text-slate-900">
      <Sidebar usuario={sesion} onLogout={cerrarSesion} />

      <main className="flex-1 min-w-0 w-full">
        <Suspense fallback={<LoaderVista />}>
          <Routes>
            <Route
              path="/clientes"
              element={<ClientesView onOrdenProgramada={() => navigate('/operaciones')} />}
            />
            <Route path="/operaciones" element={<OperacionesView />} />
            <Route path="/tickets" element={<TicketsView />} />
            <Route path="/usuarios" element={<UsuariosView />} />
            <Route path="/configuracion/zonas" element={<ZonasConfigView />} />
            <Route path="/configuracion" element={<ConfiguracionView />} />
            <Route path="*" element={<Navigate to={rutaPorDefecto} replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
};

export default App;