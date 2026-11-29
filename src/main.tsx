import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { setupPwa } from './lib/pwa.ts'
import { applyPendingWipe, migrateLegacyStorage } from './lib/localData.ts'
import { detectConsentRegion } from './lib/consent.ts'

applyPendingWipe()     // must run before anything reads local storage
migrateLegacyStorage() // one-time copy from legacy cinetrack_* keys
setupPwa()
void detectConsentRegion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </MotionConfig>
  </StrictMode>,
)
