export default function manifest() {
  return {
    name: 'VMES Canteen Reservation System',
    short_name: 'VMES',
    description: 'Browse the VMES canteen menu and reserve your next meal.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#00B14F',
    icons: [
      {
        src: '/icons/vmes-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icons/vmes-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  }
}
