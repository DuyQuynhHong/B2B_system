import type { NextConfig } from 'next';

import { env } from './src/lib/env';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${env.apiUrl}/:path*` }];
  },
};

export default nextConfig;
