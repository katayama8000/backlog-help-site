import { AutoTokenizer, AutoModel, FeatureExtractionPipeline, env } from '@huggingface/transformers';
import { INDEX_VERSION, MODEL_ID, VECTOR_SIZE, VECTOR_FILE, decodeVectors, rankArticles, type SemanticIndex } from './semantic-search';

env.allowRemoteModels = false;
env.allowLocalModels = true;
// The model registry treats absolute HTTP URLs as remote even for same-origin files.
env.localModelPath = '/semantic-model/';
if (env.backends.onnx?.wasm) {
  const wasm = env.backends.onnx.wasm;
  // Serve the runtime from the same origin; no CDN or API requests.
  const existing = wasm.wasmPaths;
  if (typeof existing === 'object' && typeof existing.mjs === 'string' && typeof existing.wasm === 'string') {
    wasm.wasmPaths = {
      mjs: new URL('/semantic-model/runtime/' + existing.mjs.split('/').pop(), self.location.origin).href,
      wasm: new URL('/semantic-model/runtime/' + existing.wasm.split('/').pop(), self.location.origin).href,
    };
  }
  wasm.numThreads = 1;
}
let extractorPromise: Promise<FeatureExtractionPipeline> | undefined;
let indexPromise: Promise<{ index: SemanticIndex; vectors: Float32Array }> | undefined;
// Explicitly load tokenizer/model: pipeline auto-discovery can miss local tokenizer metadata.
const loadExtractor = () => extractorPromise ??= Promise.all([
  AutoTokenizer.from_pretrained(MODEL_ID, { local_files_only: true }),
  AutoModel.from_pretrained(MODEL_ID, { local_files_only: true, device: 'wasm', dtype: 'q8' }),
]).then(([tokenizer, model]) => new FeatureExtractionPipeline({ task: 'feature-extraction', tokenizer, model }))
  .catch(error => {
    extractorPromise = undefined;
    throw error;
  });
const loadIndex = () => indexPromise ??= fetch('/semantic-index.json', { cache: 'no-cache' }).then(async response => {
  if (!response.ok) throw new Error('Search index not found');
  const index = await response.json() as SemanticIndex;
  if (index.version !== INDEX_VERSION || index.model !== MODEL_ID
    || index.dimensions !== VECTOR_SIZE || index.encoding !== 'float32-le'
    || index.vectors !== VECTOR_FILE || !Array.isArray(index.entries)
    || !/^[a-f0-9]{64}$/.test(index.sha256)) throw new Error('Incompatible search index');
  const vectorResponse = await fetch(VECTOR_FILE, { cache: 'no-cache' });
  if (!vectorResponse.ok) throw new Error('Vector index not found');
  const buffer = await vectorResponse.arrayBuffer();
  // Reject mismatched deployments or stale CDN/browser caches instead of misranking.
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== index.sha256) throw new Error('Vector index checksum mismatch');
  return { index, vectors: decodeVectors(buffer, index.entries.length) };
}).catch(error => {
  indexPromise = undefined;
  throw error;
});

// Serialize inference. The UI ignores stale generations when the search changes.
let queue = Promise.resolve();
let latestSequence = 0;
self.onmessage = ({ data }: MessageEvent<{ sequence: number; keyword: string; category: string }>) => {
  latestSequence = data.sequence;
  queue = queue.then(async () => {
    if (data.sequence !== latestSequence) return;
    try {
      const [extractor, { index, vectors }] = await Promise.all([loadExtractor(), loadIndex()]);
      if (data.sequence !== latestSequence) return;
      const output = await extractor('検索クエリ: ' + data.keyword.slice(0, 512), { pooling: 'mean', normalize: true });
      if (data.sequence !== latestSequence) return;
      const results = rankArticles(output.data as Float32Array, index.entries, vectors, data.category);
      self.postMessage({ sequence: data.sequence, results });
    } catch (error) {
      // Independently cached successful resources survive failures in the other resource.
      if (data.sequence !== latestSequence) return;
      self.postMessage({ sequence: data.sequence, error: String(error) });
    }
  });
};
