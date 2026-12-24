import { Suspense } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { Landed } from '@/boot/landed'
import { FrameFallback, PageFallback } from '@/components/shell/ScreenFallback'
import { childScreens, navItems } from '@/config/navigation'
import { homePath } from '@/config/public'
import { ModulePage } from '@/pages/ModulePage'
import { NotFound, RouteError, ScreenError } from '@/pages/SystemPages'
import { AppRoot } from './AppRoot'
import { RequireAccess, Start } from './RequireAccess'
import { openPages, screens, shell } from './screens'

const routes: RouteObject[] = navItems.map((item) => {
  const Screen = screens[item.path]?.Screen
  return {
    path: item.path,
    element: <RequireAccess item={item}>{Screen ? <Screen /> : <ModulePage item={item} />}</RequireAccess>,
  }
})

const childRoutes: RouteObject[] = childScreens.map((child) => {
  const { Screen } = screens[child.path]!
  return { path: child.path, element: <RequireAccess item={child}><Screen /></RequireAccess> }
})

// The public site and the full-screen pages: open to everyone, outside the menu.
const openRoutes: RouteObject[] = Object.entries(openPages).map(([path, { Screen }]) => ({
  path,
  element: <Suspense fallback={<PageFallback night={path === '/'} />}><Screen /><Landed /></Suspense>,
}))

const AppShell = shell.Screen

export const router = createBrowserRouter([
  {
    element: <AppRoot />,
    errorElement: <RouteError />,
    children: [
      ...openRoutes,
      {
        element: <Suspense fallback={<FrameFallback />}><AppShell /></Suspense>,
        // A screen that fails is replaced inside the frame, so the menu still leads somewhere.
        children: [{
          errorElement: <ScreenError />,
          children: [{ path: homePath, element: <Start /> }, ...routes, ...childRoutes, { path: '*', element: <NotFound /> }],
        }],
      },
    ],
  },
])
