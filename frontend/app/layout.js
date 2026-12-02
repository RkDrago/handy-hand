import './globals.css'

import SiteChrome from '../components/SiteChrome'

export const metadata = {
  title: 'HandyHands — find trusted local workers near you',
  description:
    'Search verified local workers by trade — AC and cooler repair, electricians, carpenters, laptop repair, plumbers and more. Chat, share photos and hire in minutes.',
}

export const viewport = {
  themeColor: '#0f766e',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  )
}
