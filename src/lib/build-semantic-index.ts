import { getCollection } from 'astro:content';
import { pipeline, env } from '@huggingface/transformers';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { INDEX_VERSION, MODEL_ID, VECTOR_SIZE, VECTOR_FILE, encodeVectors, type ArticleMetadata, type SemanticIndex } from './semantic-search';

async function buildArtifacts() {
  env.allowRemoteModels = false;
  env.localModelPath = resolve('public/semantic-model') + '/';
  const extractor = await pipeline('feature-extraction', MODEL_ID, { device: 'cpu', dtype: 'q8' });
  const entries: ArticleMetadata[] = [];
  const vectors: Float32Array[] = [];
  try {
    const docs = (await getCollection('docs', ({ data }) => !data.draft)).sort((a, b) => a.id.localeCompare(b.id));
    for (const { id, data, body } of docs) {
      // Keep title in every passage; split long articles and exclude Markdown image URLs.
      const text = (body ?? '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
      const chars = Array.from(text);
      const passages: string[] = [];
      for (let offset = 0; offset < chars.length || offset === 0; offset += 320) {
        passages.push(chars.slice(offset, offset + 400).join(''));
        if (offset + 400 >= chars.length) break;
      }
      for (const excerpt of passages) {
        const output = await extractor('検索文書: ' + [data.title, data.description, excerpt].filter(Boolean).join('\n'),
          { pooling: 'mean', normalize: true });
        const vector = Float32Array.from(output.data as Float32Array);
        if (vector.length !== VECTOR_SIZE || vector.some(x => !Number.isFinite(x))) throw new Error('Invalid model output: ' + id);
        entries.push({ url: '/' + id + '/', title: data.title, excerpt: excerpt.slice(0, 180) });
        vectors.push(vector);
      }
    }
  } finally { await extractor.dispose(); }
  const binary = encodeVectors(vectors);
  const index: SemanticIndex = {
    version: INDEX_VERSION,
    model: MODEL_ID,
    dimensions: VECTOR_SIZE,
    encoding: 'float32-le',
    vectors: VECTOR_FILE,
    sha256: createHash('sha256').update(new Uint8Array(binary)).digest('hex'),
    entries,
  };
  return { index, binary };
}

// Both static endpoints use the same generated snapshot in a build.
// During dev, regenerate on request so edits don't retain an obsolete index.
let buildPromise: ReturnType<typeof buildArtifacts> | undefined;
export function getSemanticArtifacts() {
  return import.meta.env.PROD ? buildPromise ??= buildArtifacts() : buildArtifacts();
}
