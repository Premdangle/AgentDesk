import { useCallback } from 'react'
import { startAppTour, startOnboardingTour, startFeatureTour, isFirstRun, markTourComplete } from '../lib/tours'

export function useTour() {
  const runOnboarding = useCallback(() => {
    markTourComplete()
    startOnboardingTour()
  }, [])

  const runAppTour = useCallback(() => {
    startAppTour()
  }, [])

  const runFeatureTour = useCallback((feature: string) => {
    startFeatureTour(feature as Parameters<typeof startFeatureTour>[0])
  }, [])

  const runFirstRunIfNeeded = useCallback(() => {
    if (!isFirstRun()) return
    // Mark complete synchronously so StrictMode double-invoke doesn't fire twice
    markTourComplete()
    // Delay so layout finishes rendering before tour elements are queried
    setTimeout(() => startOnboardingTour(), 800)
  }, [])

  return { runOnboarding, runAppTour, runFeatureTour, runFirstRunIfNeeded }
}
