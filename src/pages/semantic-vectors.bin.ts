import type { APIRoute } from 'astro';
import { getSemanticArtifacts } from '../lib/build-semantic-index';

export const prerender = true;
export const GET: APIRoute = async () => {
  const { binary } = await getSemanticArtifacts();
  return new Response(binary, { headers: { 'Content-Type': 'application/octet-stream' } });
};
