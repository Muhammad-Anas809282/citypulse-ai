import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/public-sans/index.css'
import '@fontsource/noto-nastaliq-urdu/arabic-400.css'
import '@fontsource/noto-nastaliq-urdu/arabic-700.css'
import '@/styles/index.css'
import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { router } from '@/app/router'
import { preload } from '@/app/screens'
import { startHeartbeat } from '@/store/heartbeat'
import { startThemeSync } from '@/store/theme'

startThemeSync()
startHeartbeat()
// The screen in the address is fetched together with the frame around it, not after it.
preload(window.location.pathname, { asked: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  </StrictMode>,
)
