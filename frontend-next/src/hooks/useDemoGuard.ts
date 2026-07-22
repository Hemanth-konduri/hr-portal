import { useAuth } from '@/context/AuthContext'
import { toast } from 'sonner'

export function useDemoGuard() {
  const { user } = useAuth()

  const isDemo = !!user?.is_demo

  const guardAction = (action?: () => void) => {
    if (isDemo) {
      toast.error('Demo accounts cannot modify data.')
      return true
    }
    action?.()
    return false
  }

  return { isDemo, guardAction }
}
