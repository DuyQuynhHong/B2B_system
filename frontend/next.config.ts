import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

import { env } from './src/lib/env';

const nextConfig: NextConfig = {
  allowedDevOrigins: ['[::1]'],
  output: 'standalone',
  reactStrictMode: true,
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${env.apiUrl}/:path*` }];
  },
};

export default function config(phase: string): NextConfig {
  return phase === PHASE_DEVELOPMENT_SERVER ? { ...nextConfig, compress: false } : nextConfig;
}
