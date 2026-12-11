export interface IndexOptions {
  site: string;
  hostAliases?: Record<string, string>;
  slashHosts?: string[];
}
export interface GraphNode {
  url: string;
  page?: boolean;
  article?: boolean;
  siteName?: string;
  title?: string;
  description?: string;
  image?: string;
}
export interface LinkIndex extends IndexOptions {
  nodes: GraphNode[];
  edges: Array<[number, number]>;
}
export function keyFor(href: string, base: string, options: IndexOptions): string | null;
export function buildIndex(pages: Iterable<{ url: string; html: string }>, options: IndexOptions): LinkIndex;
export function readPage(html: string, url: string): {
  url: string; base: string; article: boolean;
  links: Array<{ href: string; editorial: boolean }>;
  siteName?: string;
  title?: string; description?: string; image?: string;
};
