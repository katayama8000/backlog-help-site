import type { APIRoute } from 'astro';
import { getSemanticArtifacts } from '../lib/build-semantic-index';

export const prerender = true;
export const GET: APIRoute = async () => {
  const { index } = await getSemanticArtifacts();
  return new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } });
};
