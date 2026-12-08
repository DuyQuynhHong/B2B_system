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

const assistantPaths = [
  '/api/v1/management-assistant/questions',
  '/api/v1/management-assistant/feedback',
  '/api/v1/management-assistant/delivery-reassignments/preview',
  '/api/v1/management-assistant/delivery-reassignments/confirm',
];

export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) {
    return nextConfig;
  }

  const aiServiceUrl = process.env.IKIOT_LOCAL_AI_URL?.trim();

  if (!aiServiceUrl) {
    return { ...nextConfig, compress: false };
  }

  const aiService = new URL(aiServiceUrl);

  if (
    aiService.protocol !== 'http:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(aiService.hostname) ||
    aiService.username ||
    aiService.password
  ) {
    throw new Error('IKIOT_LOCAL_AI_URL must be an HTTP URL on the loopback interface.');
  }

  return {
    ...nextConfig,
    compress: false,
    async rewrites() {
      return [
        ...assistantPaths.map((source) => ({
          source,
          destination: `${aiService.origin}${source}`,
        })),
        { source: '/api/v1/:path*', destination: `${env.apiUrl}/:path*` },
      ];
    },
  };
}
