import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // `next dev` would otherwise append its own block to the hand-written AGENTS.md.
  agentRules: false,
};

export default nextConfig;
