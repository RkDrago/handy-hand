import './admin.css'

export const metadata = {
  title: 'HandyHands Admin — review & monitor',
  description: 'Verify worker listings and monitor HandyHands users, chats and activity.',
  robots: { index: false, follow: false },
}

export const viewport = {
  themeColor: '#0b1220',
  width: 'device-width',
  initialScale: 1,
}

export default function AdminLayout({ children }) {
  return children
}
