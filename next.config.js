const coursework = require('./src/data/coursework.json')

/** @type {import('next').NextConfig} */
const nextConfig = {
  /**
   * Removed static export for Vercel deployment with API routes
   * API routes require serverless functions
   */
  // output: "export",  // Commented out for Vercel deployment

  /**
   * Ensure trailing slashes for consistent URLs.
   *
   * @see https://nextjs.org/docs/app/api-reference/config/next-config-js/trailingSlash
   */
  trailingSlash: true,

  /**
   * Pin workspace root so Next.js does not infer from parent lockfiles.
   */
  outputFileTracingRoot: __dirname,

  /**
   * Keep images unoptimized for faster builds
   * Can enable optimization later if needed
   *
   * @see https://nextjs.org/docs/app/api-reference/components/image#unoptimized
   */
  images: {
    unoptimized: true,
    qualities: [75, 85],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },

  async redirects() {
    return [
      { source: '/mockups/museum/feed/:slug*/', destination: '/feed/:slug*/', permanent: true },
      { source: '/mockups/museum/feed/', destination: '/feed/', permanent: true },
      { source: '/mockups/museum/', destination: '/', permanent: true },
      { source: '/mockups/', destination: '/', permanent: true },
      { source: '/about/', destination: '/photo/about/', permanent: true },
      { source: '/contact/', destination: '/photo/contact/', permanent: true },
      // Keep old bookmarks usable while unpublished templates stay out of the route tree.
      ...['project-one', 'project-two', 'project-three', 'project-five', 'nightfind-2026'].map((slug) => ({
        source: `/photo/works/${slug}/`, destination: '/photo/works/', permanent: false,
      })),
      { source: '/works/:slug*/', destination: '/photo/works/:slug*/', permanent: true },
      { source: '/works/', destination: '/photo/works/', permanent: true },
      // Coursework used to be its own section. It now lives in /projects/; keep the old URLs working.
      { source: '/coursework/', destination: '/projects/', permanent: true },
      ...coursework.entries.map((entry) => ({
        source: `/coursework/${entry.slug}/`,
        destination: `/projects/${entry.slug}/`,
        permanent: true,
      })),
    ]
  },
}

module.exports = nextConfig
