import { Tensor, env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;
const SR = 16000, WIN = 30 * SR;
let pipe, loaded = '', job = 0, loading = Promise.resolve();

// One load at a time: a song change during the download joins it instead of starting another.
const load = (model, device) => (loading = loading.catch(() => {}).then(() => fetchModel(model, device)));
async function fetchModel(model, device) {
  const key = model + device;
  if (loaded === key) return;
  await pipe?.dispose(); pipe = null; loaded = '';
  const sizes = {};
  pipe = await pipeline('automatic-speech-recognition', `onnx-community/whisper-${model}`, {
    device, dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
    progress_callback: (p) => { if (p.status === 'progress' && p.total) { sizes[p.file] = [p.loaded, p.total]; const v = Object.values(sizes); postMessage({ type: 'download', got: v.reduce((n, x) => n + x[0], 0), of: v.reduce((n, x) => n + x[1], 0) }); } },
  });
  loaded = key;
}
const loud = (a) => { let s = 0; for (let i = 0; i < a.length; i += 8) s += a[i] * a[i]; return Math.sqrt(s / (a.length / 8)) > 0.004; };

// Words Whisper tends to invent when nobody is singing.
const INVENTED = /^(music|applause|you|i'?m|oh|bye([ -]?bye)?|thank you( (so|very) much)?|thanks|thank you for watching|thanks for watching|please subscribe|subtitles? by.*|the end|silence|موسيقى|شكرا|اشتركوا في القناة|ترجمة.*|ご視聴ありがとうございました)$/i;
const invented = (s) => INVENTED.test(s.replace(/[.!?,…。！]+/g, '').trim());

// The library assumes English unless told, so ask the model which language token comes first.
async function detect(audio) {
  const ids = pipe.model.generation_config.lang_to_id;
  if (!ids) return null;
  const { input_features } = await pipe.processor(audio);
  const start = pipe.model.config.decoder_start_token_id;
  const { logits } = await pipe.model({ input_features, decoder_input_ids: new Tensor('int64', [BigInt(start)], [1, 1]) });
  const last = logits.data.subarray(logits.data.length - logits.dims.at(-1));
  let best = null, top = -Infinity;
  for (const [tok, id] of Object.entries(ids)) if (last[id] > top) { top = last[id]; best = tok.replace(/[<|>]/g, ''); }
  return best;
}

onmessage = async ({ data: m }) => {
  if (m.type === 'cancel') { job++; return; }
  const id = ++job;
  try {
    let device = m.device;
    if (device === 'auto') device = (await navigator.gpu?.requestAdapter()) ? 'webgpu' : 'wasm';
    try { await load(m.model, device); }
    catch (e) { if (device !== 'webgpu' || m.device === 'webgpu') throw e; device = 'wasm'; await load(m.model, device); }
    if (id !== job) return;
    postMessage({ type: 'device', device });
    const audio = m.audio, out = [];
    let at = 0, language = m.language;
    if (!language) { // listen a little way in, past the intro
      const from = Math.max(0, Math.min(audio.length - WIN, Math.floor(audio.length * 0.35)));
      language = await detect(audio.slice(from, from + WIN));
      if (id !== job) return;
      postMessage({ type: 'language', language });
    }
    while (at < audio.length - SR) {
      const part = audio.subarray(at, at + WIN), t0 = at / SR;
      let step = part.length;
      if (loud(part)) {
        const r = await pipe(part, { return_timestamps: true, task: 'transcribe', ...(language ? { language } : {}), no_repeat_ngram_size: 6 });
        if (id !== job) return;
        let c = (r.chunks || []).filter((x) => x.timestamp?.[0] != null);
        // The last line is often cut off by the window edge, so hear it again at the start of the next one.
        const tail = c.at(-1);
        if (c.length > 1 && part.length === WIN && tail.timestamp[0] > 12) { step = Math.floor(tail.timestamp[0] * SR); c = c.slice(0, -1); }
        for (const x of c) {
          const text = x.text.trim();
          if (invented(text)) continue;
          if (!text || /^[\s\W]*$/u.test(text.replace(/\p{L}/gu, 'x')) || /^[[(♪*].*[\])♪*]$/u.test(text)) continue;
          if (out.length > 1 && out.at(-1).text === text && out.at(-2).text === text) continue;
          out.push({ t: t0 + x.timestamp[0], text });
        }
      }
      at += step;
      postMessage({ type: 'lines', lines: out, done: Math.min(1, at / audio.length) });
    }
    postMessage({ type: 'done', lines: out });
  } catch (e) { if (id === job) postMessage({ type: 'error', message: e?.message || String(e) }); }
};
