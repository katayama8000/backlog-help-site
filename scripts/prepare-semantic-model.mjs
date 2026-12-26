import { mkdir, access, rename, rm, copyFile, writeFile, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const model = 'ruri-v3-30m-v1';
const root = 'public/semantic-model';
const converted = 'onnx-community/ruri-v3-30m-ONNX/resolve/1b41a27f31213fc55a9c4653c067770e39406408';
const original = 'cl-nagoya/ruri-v3-30m/resolve/24899e5de370b56d179604a007c0d727bf144504';

async function downloadFile(url, target) {
  try { await access(target); return; } catch {}
  await mkdir(dirname(target), { recursive: true });
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error(`Model download failed: ${url} (${response.status})`);
  const temporary = target + '.tmp';
  try {
    await writeFile(temporary, Buffer.from(await response.arrayBuffer()));
    await rename(temporary, target);
  } finally { await rm(temporary, { force: true }); }
  console.log('Downloaded', target);
}

const download = (repo, file) => downloadFile(`https://huggingface.co/${repo}/${file}`, join(root, model, file));

// The ONNX conversion repository lacks the original tokenizer; use the pinned source.
await Promise.all([
  ...['config.json', 'onnx/model_quantized.onnx'].map(file => download(converted, file)),
  ...['tokenizer.json', 'tokenizer_config.json', 'special_tokens_map.json', 'README.md'].map(file => download(original, file)),
]);
const wasmDir = join(root, 'runtime');
await mkdir(wasmDir, { recursive: true });
for (const suffix of ['', '.asyncify']) {
  for (const ext of ['mjs', 'wasm']) {
    const file = `ort-wasm-simd-threaded${suffix}.${ext}`;
    await copyFile(join('node_modules/onnxruntime-web/dist', file), join(wasmDir, file));
  }
}
const ortCommit = (await readFile('node_modules/onnxruntime-web/__commit.txt', 'utf8')).trim();
for (const file of ['LICENSE', 'ThirdPartyNotices.txt']) {
  await downloadFile(`https://raw.githubusercontent.com/microsoft/onnxruntime/${ortCommit}/${file}`, join(wasmDir, file));
}
await copyFile('node_modules/@huggingface/transformers/LICENSE', join(root, model, 'LICENSE.txt'));
await copyFile('node_modules/@huggingface/transformers/LICENSE', join(root, 'TRANSFORMERS-LICENSE.txt'));
await writeFile(join(root, model, 'NOTICE.txt'), 'Ruri v3 by CL Research Group in Nagoya, Apache-2.0. Source https://huggingface.co/' + original.replace('/resolve/', '/tree/') + '\nONNX conversion https://huggingface.co/' + converted.replace('/resolve/', '/tree/') + '\n');
