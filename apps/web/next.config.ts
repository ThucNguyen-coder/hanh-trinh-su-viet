import type { NextConfig } from 'next';

/** The browser only talks to this site; /api/v1 is passed on to the NestJS server. */
const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  // The rules for this repository are in /AGENTS.md; do not generate another file here.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The browser tests build into their own folder, next to the normal build.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  transpilePackages: ['@su-viet/shared'],
  rewrites: async () => [{ source: '/api/v1/:path*', destination: `${apiUrl}/api/v1/:path*` }],
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    },
  ],
};

export default config;
