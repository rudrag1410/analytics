import type { NextConfig } from 'next';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  // The API is served under the web origin: first-party cookies, no CORS, and the
  // analytics ingest endpoint is harder for blockers to single out.
  async rewrites() {
    return [{ source: '/v1/:path*', destination: `${API_URL}/v1/:path*` }];
  },
  experimental: { optimizePackageImports: ['@chakra-ui/react', 'lucide-react'] },
};

export default nextConfig;
