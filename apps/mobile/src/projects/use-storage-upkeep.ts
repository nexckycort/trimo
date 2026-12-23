import { useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { reportAndReturn } from '@/lib/nexo'

const SETTLE_MS = 5000

export const useStorageUpkeep = () =>
  useFocusEffect(
    useCallback(() => {
      const visit = { active: true }
      const timer = setTimeout(
        () =>
          void import('@/lib/storage-upkeep')
            .then((upkeep) => upkeep.tidyStorage(visit))
            .catch(reportAndReturn('storage-upkeep', null)),
        SETTLE_MS
      )
      return () => {
        visit.active = false
        clearTimeout(timer)
      }
    }, [])
  )
