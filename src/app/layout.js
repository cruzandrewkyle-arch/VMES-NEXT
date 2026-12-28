import './globals.css'
import PwaRegistration from './_components/PwaRegistration'

export const metadata = {
  title: 'VMES',
  applicationName: 'VMES',
  description: 'VMES Canteen Reservation System',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'VMES',
  },
  icons: {
    icon: [{ url: '/icons/vmes-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/vmes-180.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport = {
  themeColor: '#00B14F',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <PwaRegistration />
        {children}
      </body>
    </html>
  )
}