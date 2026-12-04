import type { LinkIndex } from './index.js';
export interface GraphViewOptions {
  /** URL of the center node. Defaults to the current page for article graphs. */
  center?: string;
  /** Number of other nodes to show. Defaults to 8. */
  maxNeighbors?: number;
}
export function mountPostgraph(index: LinkIndex, root?: Document, options?: GraphViewOptions): () => void;
