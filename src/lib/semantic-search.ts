export const MODEL_ID = 'ruri-v3-30m-v1';
export const INDEX_VERSION = 2;
export const VECTOR_SIZE = 256;
export const VECTOR_FILE = '/semantic-vectors.bin';

export interface ArticleMetadata {
  url: string;
  title: string;
  excerpt: string;
}
export interface SemanticIndex {
  version: number;
  model: string;
  dimensions: number;
  encoding: 'float32-le';
  vectors: string;
  sha256: string;
  entries: ArticleMetadata[];
}
export interface SemanticResult extends ArticleMetadata {
  score: number;
}

// Explicit little-endian representation, independent of the build machine.
export function encodeVectors(vectors: readonly Float32Array[]): ArrayBuffer {
  const buffer = new ArrayBuffer(vectors.length * VECTOR_SIZE * 4);
  const view = new DataView(buffer);
  vectors.forEach((vector, row) => {
    if (vector.length !== VECTOR_SIZE || vector.some(x => !Number.isFinite(x))) throw new Error('Invalid article embedding');
    vector.forEach((value, col) => view.setFloat32((row * VECTOR_SIZE + col) * 4, value, true));
  });
  return buffer;
}

export function decodeVectors(buffer: ArrayBuffer, count: number): Float32Array {
  if (!Number.isSafeInteger(count) || count < 0 || buffer.byteLength !== count * VECTOR_SIZE * 4) {
    throw new Error('Invalid vector index length');
  }
  // Nearly all current browsers are little-endian; keep a portable fallback.
  const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const vectors = littleEndian ? new Float32Array(buffer) : new Float32Array(count * VECTOR_SIZE);
  if (!littleEndian) {
    const view = new DataView(buffer);
    for (let i = 0; i < vectors.length; i++) vectors[i] = view.getFloat32(i * 4, true);
  }
  if (vectors.some(x => !Number.isFinite(x))) throw new Error('Invalid article embedding');
  return vectors;
}

export function rankArticles(
  query: Float32Array,
  entries: ArticleMetadata[],
  vectors: Float32Array,
  category: string,
  limit = 5,
): SemanticResult[] {
  if (query.length !== VECTOR_SIZE || query.some(x => !Number.isFinite(x))) throw new Error('Invalid query embedding');
  if (vectors.length !== entries.length * VECTOR_SIZE) throw new Error('Mismatched index');
  const best = new Map<string, SemanticResult>();
  for (let row = 0; row < entries.length; row++) {
    const { url, title, excerpt } = entries[row];
    if (category !== 'all' && url.split('/')[1] !== category) continue;
    // Both embeddings are L2-normalized. Score is their dot product.
    let score = 0;
    const offset = row * VECTOR_SIZE;
    for (let col = 0; col < VECTOR_SIZE; col++) score += query[col] * vectors[offset + col];
    if (!best.has(url) || score > best.get(url)!.score) best.set(url, { url, title, excerpt, score });
  }
  // Scores are rankings, not confidence probabilities. No unvalidated cutoff.
  return [...best.values()].sort((a, b) => b.score - a.score || a.url.localeCompare(b.url)).slice(0, limit);
}
