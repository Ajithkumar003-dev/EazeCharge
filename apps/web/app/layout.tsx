import type { Metadata, Viewport } from 'next'
import { Plus_Jakarta_Sans } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'
import { Toaster } from '@/components/ui/toaster'

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'EazeCharge — Charging Made Easy',
  description: "India's most intelligent EV Charging Station Aggregator. Find, book, and navigate to EV chargers with AI-powered trip planning.",
  manifest: '/manifest.json',
  applicationName: 'EazeCharge',
  keywords: ['EV charging', 'electric vehicle', 'EV charger India', 'charging station', 'trip planner'],
  authors: [{ name: 'EazeCharge' }],
  openGraph: {
    title: 'EazeCharge — Charging Made Easy',
    description: "India's most intelligent EV Charging Station Aggregator",
    images: ['/og-image.png'],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EazeCharge',
    description: "India's most intelligent EV Charging Station Aggregator",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'EazeCharge',
  },
}

export const viewport: Viewport = {
  themeColor: '#0A0A0F',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://api.mapbox.com" />
        <link rel="preconnect" href="https://events.mapbox.com" />
        <link href="https://api.mapbox.com/mapbox-gl-js/v3.3.0/mapbox-gl.css" rel="stylesheet" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
      </head>
      <body className={`${jakarta.variable} font-sans bg-background text-white antialiased`}>
        <Providers>
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  )
}
