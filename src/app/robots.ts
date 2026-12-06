import type { MetadataRoute } from 'next';

/**
 * Crawlers that collect pages to train AI models are asked to stay away (the owner's choice,
 * 2026-12-06); the Vercel firewall's AI Bots ruleset denies the ones that ignore this
 * (docs/operations.md). Search engines may read every public page, never the author's.
 */
export const AI_CRAWLERS = [
  'GPTBot',
  'ClaudeBot',
  'anthropic-ai',
  'CCBot',
  'Google-Extended',
  'Applebot-Extended',
  'PerplexityBot',
  'Bytespider',
  'meta-externalagent',
  'Amazonbot',
  'cohere-ai',
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: [...AI_CRAWLERS], disallow: '/' },
      { userAgent: '*', disallow: '/author' },
    ],
  };
}
