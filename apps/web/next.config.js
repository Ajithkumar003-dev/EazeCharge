/** @type {import('next').NextConfig} */
const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
  runtimeCaching: [
    {
      urlPattern: /^https:\/\/api\.mapbox\.com\/.*/,
      handler: 'CacheFirst',
      options: {
        cacheName: 'mapbox-tiles',
        expiration: { maxEntries: 200, maxAgeSeconds: 7 * 24 * 60 * 60 },
      },
    },
    {
      urlPattern: /^https:\/\/api\.eazecharge\.in\/v1\/chargers.*/,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'charger-data',
        expiration: { maxEntries: 50, maxAgeSeconds: 5 * 60 },
      },
    },
  ],
})

const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@eazecharge/shared'],
  images: {
    domains: [
      'eazecharge-media-prod.s3.ap-south-1.amazonaws.com',
      'd1234567890.cloudfront.net',
      'lh3.googleusercontent.com',
    ],
  },
  experimental: {
    serverActions: { allowedOrigins: ['localhost:3000'] },
  },
}

module.exports = withPWA(nextConfig)
