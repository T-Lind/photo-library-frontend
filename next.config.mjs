/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Standalone output keeps the production Docker image small: it bundles
  // only the files the server actually needs instead of all of node_modules.
  output: 'standalone',
  eslint: { dirs: ['app', 'components', 'lib', 'hooks'] },
}

export default nextConfig
