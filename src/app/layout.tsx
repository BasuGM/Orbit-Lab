import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import 'katex/dist/katex.min.css'
import './globals.css'

const inter = localFont({
  src: '../../public/fonts/InterVariable.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'swap',
  variable: '--font-inter',
})

export const metadata: Metadata = {
  title: 'OrbitLab — The art of staying in orbit',
  description:
    'Interactive orbital mechanics simulator, guided launch experiments, and live physics lessons.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#07080a',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  )
}
