'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { AuthGuard } from '@/components/auth/AuthGuard'

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000,         // 30 seconds
            gcTime: 5 * 60 * 1000,        // 5 minutes
            retry: (failureCount, error) => {
              // Don't retry on 4xx errors
              if ((error as { status?: number }).status && (error as { status?: number }).status! < 500) return false
              return failureCount < 2
            },
            refetchOnWindowFocus: false,
          },
        },
      })
  )

  return (
    <QueryClientProvider client={queryClient}>
      <AuthGuard>{children}</AuthGuard>
    </QueryClientProvider>
  )
}
