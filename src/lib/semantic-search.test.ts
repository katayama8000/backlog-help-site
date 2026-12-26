import { expect, test } from 'bun:test';
import { decodeVectors, encodeVectors, rankArticles, VECTOR_SIZE } from './semantic-search';
const v = (x: number, y = 0) => new Float32Array([x, y, ...Array(VECTOR_SIZE - 2).fill(0)]);
const entry = (url: string) => ({ url, title: url, excerpt: 'test' });
const pack = (...vectors: Float32Array[]) => decodeVectors(encodeVectors(vectors), vectors.length);

test('float32 little endian roundtrips exactly', () => {
  const vector = v(0.123456789, -0.98765);
  const binary = encodeVectors([vector]);
  expect(binary.byteLength).toBe(1024);
  expect(new DataView(binary).getFloat32(0, true)).toBe(vector[0]);
  expect(decodeVectors(binary, 1)).toEqual(vector);
});
test('ranks by cosine on normalized vectors and deduplicates passages', () => {
  const result = rankArticles(v(1), [
    entry('/issues/a/'), entry('/issues/b/'), entry('/issues/a/'),
  ], pack(v(0, 1), v(0.6, 0.8), v(1)), 'all');
  expect(result.map(x => x.url)).toEqual(['/issues/a/', '/issues/b/']);
  expect(result[0].score).toBe(1);
});
test('respects category and result limit', () => {
  const entries = [entry('/faq/a/'), entry('/issues/b/'), entry('/issues/c/')];
  expect(rankArticles(v(1), entries, pack(v(1), v(1), v(0, 1)), 'issues', 1).map(x => x.url)).toEqual(['/issues/b/']);
});
test('rejects incompatible or nonfinite vectors and mismatched index length', () => {
  expect(() => rankArticles(new Float32Array([1]), [], new Float32Array(), 'all')).toThrow();
  expect(() => encodeVectors([v(NaN)])).toThrow();
  expect(() => decodeVectors(new ArrayBuffer(3), 1)).toThrow();
  expect(() => decodeVectors(v(NaN).buffer, 1)).toThrow();
  expect(() => rankArticles(v(1), [entry('/faq/a/')], new Float32Array(), 'all')).toThrow();
});
