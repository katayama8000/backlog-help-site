import { readFileSync } from 'node:fs';
import { decodeVectors, rankArticles, VECTOR_SIZE, type SemanticIndex } from '../src/lib/semantic-search';

// Reuse actual demo article metadata and Float32 vectors, with unique synthetic URLs.
// Measures search computation and uncompressed index sizes; no network or model inference.
const sample = JSON.parse(readFileSync('dist/semantic-index.json', 'utf8')) as SemanticIndex;
const sampleBytes = readFileSync('dist/semantic-vectors.bin');
const sampleVectors = decodeVectors(Uint8Array.from(sampleBytes).buffer, sample.entries.length);
const query = sampleVectors.slice(0, VECTOR_SIZE);
const sizes = [1_000, 5_000, 10_000, 50_000, 100_000];
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
for (const size of sizes) {
  const entries = Array.from({ length: size }, (_, i) => ({
    ...sample.entries[i % sample.entries.length],
    url: '/issues/synthetic-' + i + '/',
  }));
  const vectors = new Float32Array(size * VECTOR_SIZE);
  for (let i = 0; i < size; i++) {
    const offset = i % sample.entries.length * VECTOR_SIZE;
    vectors.set(sampleVectors.subarray(offset, offset + VECTOR_SIZE), i * VECTOR_SIZE);
  }
  const metadataBytes = new TextEncoder().encode(JSON.stringify({ ...sample, entries })).byteLength;
  for (let i = 0; i < 3; i++) rankArticles(query, entries, vectors, 'all');
  const durations = Array.from({ length: 9 }, () => {
    const start = performance.now();
    rankArticles(query, entries, vectors, 'all');
    return performance.now() - start;
  });
  console.log(JSON.stringify({
    passages: size,
    vectorBytes: vectors.byteLength,
    metadataBytes,
    rankMedianMs: Number(median(durations).toFixed(2)),
  }));
}
