/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  experimental: {
    serverActions: {
      bodySizeLimit: '6mb',
      allowedOrigins: ['j067dwv9-3000.asse.devtunnels.ms', 'localhost:3000'],
    },
  },
};

export default nextConfig;
