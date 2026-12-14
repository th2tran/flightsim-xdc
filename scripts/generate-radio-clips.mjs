import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { RADIO_CLIPS } from '../src/app/sim/radio-clips.ts';

const [toolsArg, modelArg, ...selectedFiles] = process.argv.slice(2);
if (!toolsArg || !modelArg) throw new Error('Usage: node scripts/generate-radio-clips.mjs <tools-directory> <model-directory>');
const tools = resolve(toolsArg, 'node_modules');
const model = resolve(modelArg);
const modelHash = createHash('sha256').update(await readFile(join(model, 'onnx/model_quantized.onnx'))).digest('hex');
if (modelHash !== 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478') {
  throw new Error('Unexpected Kokoro model SHA-256');
}
const clips = Object.values(RADIO_CLIPS).filter(clip => !selectedFiles.length || selectedFiles.includes(clip.file));
if (selectedFiles.some(name => !clips.some(clip => clip.file === name))) throw new Error('Unknown radio clip selected');
const voices = new Set(clips.map(clip => clip.voice));

function repeatWithRaisedPitch(wav, pitch) {
  const original = wav.subarray(44);
  let first = 0, last = original.length / 4 - 1;
  while (first < last && Math.abs(original.readFloatLE(first * 4)) < 0.008) first++;
  while (last > first && Math.abs(original.readFloatLE(last * 4)) < 0.008) last--;
  if (first === last) throw new Error('Generated radio clip is silent');
  first = Math.max(0, first - 600);
  last = Math.min(original.length / 4, last + 1200);
  const samples = original.subarray(first * 4, last * 4);
  const header = Buffer.from(wav.subarray(0, 44));
  header.writeUInt32LE(samples.length + 36, 4);
  header.writeUInt32LE(samples.length, 40);
  const processed = spawnSync('ffmpeg', [
    '-v', 'error', '-i', 'pipe:0', '-af', `rubberband=pitch=${pitch}`, '-f', 'f32le', 'pipe:1',
  ], { input: Buffer.concat([header, samples]), maxBuffer: 16 * 1024 * 1024 });
  if (processed.error) throw processed.error;
  if (processed.status !== 0) throw new Error(`Pitch adjustment failed: ${processed.stderr.toString()}`);
  const silence = Buffer.alloc(2400 * 4);
  const data = Buffer.concat([samples, silence, processed.stdout]);
  header.writeUInt32LE(data.length + 36, 4);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}
const files = new Map([
  ['/kokoro.js', join(tools, 'kokoro-js/dist/kokoro.web.js')],
  ...['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']
    .map(name => [`/model/${name}`, join(model, name)]),
  ...['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']
    .map(name => [`/wasm/${name}`, join(tools, '@huggingface/transformers/dist', name)]),
]);

const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/') { response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html>'); return; }
  if (pathname === '/favicon.ico') { response.writeHead(204).end(); return; }
  const path = files.get(pathname);
  if (!path) { response.writeHead(404).end(); return; }
  void readFile(path).then(data => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Content-Type', path.endsWith('.wasm') ? 'application/wasm'
      : path.endsWith('.js') || path.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream');
    response.end(data);
  }).catch(error => { console.error(error); response.writeHead(500).end(); });
});
await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true });
  const page = await browser.newPage();
  page.on('console', message => console.log('[browser]', message.text()));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    const modelMatch = url.href.match(/^https:\/\/huggingface\.co\/machstrike\/kokoro\/resolve\/main\/(.+)$/);
    if (modelMatch) {
      const path = files.get(`/model/${modelMatch[1]}`);
      if (!path) return route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' } });
      return route.fulfill({ status: 302, headers: {
        'Access-Control-Allow-Origin': '*', Location: `${origin}/model/${modelMatch[1]}`,
      } });
    }
    const match = url.href.match(/^https:\/\/huggingface\.co\/onnx-community\/Kokoro-82M-v1\.0-ONNX\/resolve\/main\/voices\/([a-z0-9_]+)\.bin$/);
    if (match && voices.has(match[1])) return route.fulfill({ status: 200, body: await readFile(join(tools, `kokoro-js/voices/${match[1]}.bin`)) });
    throw new Error(`Unexpected external request: ${url.href}`);
  });
  await page.goto(origin);
  await page.evaluate(async base => {
    const { KokoroTTS, env } = await import(`${base}/kokoro.js`);
    env.wasmPaths = `${base}/wasm/`;
    window.tts = await KokoroTTS.from_pretrained('machstrike/kokoro', { dtype: 'q8', device: 'wasm' });
  }, origin);
  await mkdir('public/radio', { recursive: true });
  let manifest = {};
  try { manifest = JSON.parse(await readFile('public/radio/manifest.json', 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const clip of clips) {
    console.log(`Generating ${clip.file} (${clip.voice})`);
    const bytes = await page.evaluate(async ({ line, voice, synthesisText, speed }) => {
      const text = (synthesisText ?? line.replace(/^(COMMAND|VIPER 1-1|WINGMAN):\s*/, ''))
        .replace(/\bViper 1-1\b/gi, 'Viper one one');
      const audio = await window.tts.generate(text, { voice, speed: speed ?? 1 });
      return Array.from(new Uint8Array(audio.toWav()));
    }, clip);
    const original = Buffer.from(bytes);
    const wav = 'repeatPitch' in clip ? repeatWithRaisedPitch(original, clip.repeatPitch) : original;
    await writeFile(join('public/radio', clip.file), wav);
    manifest[clip.file] = {
      line: clip.line, voice: clip.voice,
      ...('synthesisText' in clip ? { synthesisText: clip.synthesisText } : {}),
      ...('speed' in clip ? { speed: clip.speed } : {}),
      ...('repeatPitch' in clip ? { repeatPitch: clip.repeatPitch } : {}),
      sha256: createHash('sha256').update(wav).digest('hex'),
    };
  }
  if (!selectedFiles.length) manifest = Object.fromEntries(clips.map(clip => [clip.file, manifest[clip.file]]));
  await writeFile('public/radio/manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
} finally {
  await browser?.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
