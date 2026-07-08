'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuthStore } from '@/store/userStore'
import { connectSocket, disconnectSocket } from '@/lib/socket'

const PUBLIC_PATHS = ['/login', '/onboarding']

interface Props {
  children: React.ReactNode
}

export function AuthGuard({ children }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const { isAuthenticated } = useAuthStore()

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p))

  useEffect(() => {
    if (!isAuthenticated && !isPublic) {
      router.replace('/login')
    }
  }, [isAuthenticated, isPublic, router])

  // Connect socket when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      connectSocket()
    } else {
      disconnectSocket()
    }
    return () => {
      // Keep socket alive across route changes; only disconnect on logout
    }
  }, [isAuthenticated])

  // Show nothing while redirecting
  if (!isAuthenticated && !isPublic) return null

  return <>{children}</>
}
