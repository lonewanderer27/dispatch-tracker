import { Refine } from '@refinedev/core'
import { AuthPage, ThemedLayout, useNotificationProvider } from '@refinedev/antd'
import '@refinedev/antd/dist/reset.css'
import routerProvider, {
  CatchAllNavigate,
  DocumentTitleHandler,
  UnsavedChangesNotifier,
} from '@refinedev/react-router'
import { App as AntApp, ConfigProvider, Spin } from 'antd'
import { Fragment, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router'
import { features } from '@/app/features'
import { AuthGate } from '@/app/AuthGate'
import { RoleOutlet } from '@/app/RoleOutlet'
import { ThemeSync } from '@/app/ThemeSync'
import { accessControlProvider } from '@/app/providers/accessControlProvider'
import { authProvider } from '@/app/providers/authProvider'
import { refineDataProvider, refineLiveProvider } from '@/app/providers/dataProvider'
import { BrandTitle } from '@/shared/brand/BrandTitle'
import { brandThemeFor } from '@/shared/brand/theme'
import { useResolvedTheme } from '@/shared/theme/useResolvedTheme'
import { AppHeader } from '@/shared/ui/AppHeader'

const resources = features.map((feature) => feature.resource)

export default function App() {
  const mode = useResolvedTheme()

  return (
    <ConfigProvider theme={brandThemeFor(mode)}>
      <AntApp>
        <Refine
          dataProvider={{ default: refineDataProvider }}
          liveProvider={refineLiveProvider}
          authProvider={authProvider}
          accessControlProvider={accessControlProvider}
          routerProvider={routerProvider}
          notificationProvider={useNotificationProvider}
          resources={resources}
          options={{
            liveMode: 'auto',
            syncWithLocation: true,
            disableTelemetry: true,
            projectId: 'dispatch-tracker',
          }}
        >
          <Routes>
            <Route
              element={
                <AuthGate
                  fallback={<CatchAllNavigate to="/login" />}
                  keepDuringRefetch="authenticated"
                >
                  <ThemedLayout Title={BrandTitle} Header={AppHeader}>
                    <div className="app-content">
                      <Suspense
                        fallback={
                          <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
                            <Spin size="large" />
                          </div>
                        }
                      >
                        <RoleOutlet />
                      </Suspense>
                    </div>
                  </ThemedLayout>
                </AuthGate>
              }
            >
              {features.map((feature) => (
                <Fragment key={feature.resource.name}>{feature.routes}</Fragment>
              ))}
            </Route>

            <Route
              element={
                <AuthGate fallback={<Outlet />} keepDuringRefetch="unauthenticated">
                  <Navigate to="/" replace />
                </AuthGate>
              }
            >
              <Route
                path="/login"
                element={<AuthPage type="login" title={<BrandTitle collapsed={false} />} />}
              />
              <Route
                path="/register"
                element={<AuthPage type="register" title={<BrandTitle collapsed={false} />} />}
              />
              <Route
                path="/forgot-password"
                element={
                  <AuthPage type="forgotPassword" title={<BrandTitle collapsed={false} />} />
                }
              />
            </Route>

            {/* Outside both groups on purpose: the recovery link signs the user in, and the
                signed-out group would redirect a signed-in user away before the password is set. */}
            <Route
              path="/update-password"
              element={<AuthPage type="updatePassword" title={<BrandTitle collapsed={false} />} />}
            />
          </Routes>
          <UnsavedChangesNotifier />
          <DocumentTitleHandler />
          <ThemeSync />
        </Refine>
      </AntApp>
    </ConfigProvider>
  )
}
