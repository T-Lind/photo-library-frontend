import type { Metadata, Viewport } from 'next'

import { AppShell } from '@/components/app-shell'
import { Providers } from './providers'
import './globals.css'

export const metadata: Metadata = {
  title: 'photolib',
  description: 'Your photo library — searchable by description, by face, and by date.',
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0e0e11' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: next-themes sets the class on <html> before
    // React hydrates, which is the point — it avoids a light-mode flash.
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  )
}
