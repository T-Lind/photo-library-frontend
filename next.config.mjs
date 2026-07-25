/** @type {import('next').NextConfig} */

// `npm run build:export` sets this. In export mode Next emits a folder of
// static files that the Python backend serves directly, so the packaged app
// is a single process with no Node.js at runtime.
const isExport = process.env.NEXT_OUTPUT === 'export'

// Where the API lives when running the two servers separately in dev.
const devApi = process.env.PHOTOLIB_API_URL || 'http://localhost:8000'

const nextConfig = {
  reactStrictMode: true,
  output: isExport ? 'export' : 'standalone',
  // Export mode writes /people.html rather than /people/index.html unless
  // trailing slashes are on; the backend handles both, and keeping URLs
  // clean matches how the app is linked internally.
  trailingSlash: false,
  images: { unoptimized: true },
  eslint: { dirs: ['app', 'components', 'lib', 'hooks'] },

  // In dev the UI proxies /api to the backend, so the browser only ever
  // makes same-origin requests — identical to how the packaged app
  // behaves, and CORS never enters the picture.
  ...(isExport
    ? {}
    : {
        async rewrites() {
          return [{ source: '/api/:path*', destination: `${devApi}/api/:path*` }]
        },
      }),
}

export default nextConfig
