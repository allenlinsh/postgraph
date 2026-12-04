import type { AstroIntegration } from 'astro';
import type { IndexOptions } from '../../index.js';
export default function postgraph(options?: Omit<IndexOptions, 'site'> & {
  metadata?: boolean;
  cacheFile?: string;
  devPaths?: string[];
}): AstroIntegration;
