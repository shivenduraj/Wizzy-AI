const IMAGE_TIMEOUT_MS = 18000;
const HORDE_POLL_INTERVAL_MS = 2000;
const HORDE_MAX_WAIT_MS = 55000;

const SIZE_MAP = {
  '1:1': { standard: { width: 512, height: 512 }, hd: { width: 768, height: 768 } },
  '16:9': { standard: { width: 768, height: 448 }, hd: { width: 1024, height: 576 } },
  '9:16': { standard: { width: 448, height: 768 }, hd: { width: 576, height: 1024 } },
  '4:3': { standard: { width: 640, height: 512 }, hd: { width: 768, height: 576 } },
  '3:4': { standard: { width: 512, height: 640 }, hd: { width: 576, height: 768 } },
};

const STYLE_MODIFIERS = {
  none: '',
  realistic: 'photorealistic, ultra detailed, natural lighting, sharp focus',
  cinematic: 'cinematic film still, dramatic lighting, shallow depth of field, color graded',
  '3d': '3D octane render, clean studio lighting, smooth materials, isometric precision',
  anime: 'anime key visual, crisp linework, vibrant cel shading, studio quality',
  illustration: 'editorial vector illustration, clean composition, refined color palette',
  minimal: 'minimalist Swiss design, clean negative space, geometric balance',
  digital_art: 'digital concept art, rich textures, intricate detail, professional artwork',
};

function buildStyledPrompt(prompt, style) {
  const mod = STYLE_MODIFIERS[style] || '';
  return mod ? `${prompt.trim()}, ${mod}` : prompt.trim();
}

function align64(val, min = 384, max = 768) {
  const rounded = Math.round(val / 64) * 64;
  return Math.min(max, Math.max(min, rounded));
}

async function fetchPollinationsImage(styledPrompt, width, height, seed) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);

  try {
    const headers = {};
    if (process.env.POLLINATIONS_API_KEY) {
      headers.Authorization = `Bearer ${process.env.POLLINATIONS_API_KEY}`;
    }
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(styledPrompt)}?width=${width}&height=${height}&nologo=true&seed=${seed}`;
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Image provider returned HTTP ${res.status}.`);
    }
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) {
      throw new Error('Image provider did not return a valid image.');
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) {
      throw new Error('Image provider returned an empty image.');
    }
    return {
      imageDataUrl: `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`,
      seed,
      provider: 'pollinations',
      width,
      height,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Image generation timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function isSafePublicHttpsUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchAiHordeImage(styledPrompt, width, height, seed) {
  const hordeW = align64(width, 384, 768);
  const hordeH = align64(height, 384, 768);
  const apiKey = process.env.AI_HORDE_API_KEY || '0000000000';

  const submitRes = await fetch('https://aihorde.net/api/v2/generate/async', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: apiKey,
      'Client-Agent': 'WizzyAI:1.0:wizzy-ai',
    },
    body: JSON.stringify({
      prompt: styledPrompt,
      params: {
        width: hordeW,
        height: hordeH,
        steps: 18,
        seed: String(seed),
        n: 1,
      },
    }),
  });

  if (!submitRes.ok) {
    throw new Error(`AI Horde returned HTTP ${submitRes.status}.`);
  }

  const submitData = await submitRes.json();
  const jobId = submitData.id;
  if (!jobId) {
    throw new Error('AI Horde did not return a job ID.');
  }

  const start = Date.now();
  while (Date.now() - start < HORDE_MAX_WAIT_MS) {
    await new Promise((r) => setTimeout(r, HORDE_POLL_INTERVAL_MS));
    const statusRes = await fetch(`https://aihorde.net/api/v2/generate/status/${encodeURIComponent(jobId)}`);
    if (!statusRes.ok) continue;
    const statusData = await statusRes.json();
    if (statusData.faulted) {
      throw new Error('AI Horde generation faulted.');
    }
    if (statusData.done && Array.isArray(statusData.generations) && statusData.generations[0]?.img) {
      const imgUrl = statusData.generations[0].img;
      if (!isSafePublicHttpsUrl(imgUrl)) {
        throw new Error('Upstream image URL failed security validation.');
      }
      const imgRes = await fetch(imgUrl);
      if (!imgRes.ok) {
        throw new Error(`Failed to download generated image (HTTP ${imgRes.status}).`);
      }
      const contentType = imgRes.headers.get('content-type') || 'image/webp';
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (!buf.length) {
        throw new Error('Downloaded generated image was empty.');
      }
      return {
        imageDataUrl: `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`,
        seed,
        provider: 'ai-horde',
        width: hordeW,
        height: hordeH,
      };
    }
  }

  throw new Error('Image generation timed out waiting for AI Horde.');
}

async function fetchImageWithFallback(styledPrompt, width, height, seed) {
  try {
    return await fetchPollinationsImage(styledPrompt, width, height, seed);
  } catch (pollinationsErr) {
    try {
      return await fetchAiHordeImage(styledPrompt, width, height, seed);
    } catch (hordeErr) {
      throw new Error(`${pollinationsErr.message} Fallback failed: ${hordeErr.message}`);
    }
  }
}

/**
 * Generates 1 to 4 image variations using the configured image provider with automatic fallback.
 */
async function generateImages({ prompt, style = 'realistic', aspectRatio = '1:1', quality = 'standard', count = 1 }) {
  const dims = (SIZE_MAP[aspectRatio] || SIZE_MAP['1:1'])[quality === 'hd' ? 'hd' : 'standard'];
  const styledPrompt = buildStyledPrompt(prompt, style);
  const safeCount = Math.min(4, Math.max(1, Number(count) || 1));

  const seeds = Array.from({ length: safeCount }, () => Math.floor(Math.random() * 1000000) + 1);
  const results = await Promise.all(
    seeds.map((seed) => fetchImageWithFallback(styledPrompt, dims.width, dims.height, seed))
  );

  return { styledPrompt, results };
}

module.exports = {
  generateImages,
  buildStyledPrompt,
  SIZE_MAP,
  STYLE_MODIFIERS,
};
