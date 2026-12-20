// Cached procedural offscreen canvas textures for grounded, realistic surface detail at 60fps on mobile.

export interface ProceduralTextures {
  concrete: CanvasPattern | null;
  steel: CanvasPattern | null;
  dirt: CanvasPattern | null;
  grain: CanvasPattern | null;
  metalDeck: CanvasPattern | null;
}

let cached: ProceduralTextures | null = null;

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function buildConcreteTexture(): HTMLCanvasElement {
  const size = 96;
  const [c, ctx] = makeCanvas(size, size);
  const r = rand(4049);

  // Fine mineral aggregate & subtle tonal blotches
  for (let i = 0; i < 650; i++) {
    const x = r() * size;
    const y = r() * size;
    const s = 1 + r() * 2.2;
    const bright = r() > 0.5;
    ctx.fillStyle = bright
      ? `rgba(255,255,255,${0.02 + r() * 0.055})`
      : `rgba(0,0,0,${0.03 + r() * 0.08})`;
    ctx.fillRect(x, y, s, s);
  }

  // Subtle vertical rainwater weathering streaks
  for (let i = 0; i < 12; i++) {
    const x = r() * size;
    const w = 1 + r() * 3.5;
    const h = 24 + r() * 56;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgba(0,0,0,${0.06 + r() * 0.07})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, h);
  }

  // Hairline cracks
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 3; i++) {
    let x = r() * size;
    let y = r() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (r() - 0.5) * 18;
      y += r() * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return c;
}

function buildSteelTexture(): HTMLCanvasElement {
  const size = 64;
  const [c, ctx] = makeCanvas(size, size);
  const r = rand(8821);

  // Horizontal brushed steel sheen lines
  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle =
      r() > 0.5
        ? `rgba(255,255,255,${0.015 + r() * 0.04})`
        : `rgba(0,0,0,${0.02 + r() * 0.05})`;
    ctx.fillRect(0, y, size, 1);
  }

  // Subtle diagonal scratches
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 7; i++) {
    const x = r() * size;
    const y = r() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 8 + r() * 14, y + (r() - 0.5) * 6);
    ctx.stroke();
  }

  // Subtle oil/rust speckles
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `rgba(92,42,18,${0.04 + r() * 0.08})`;
    ctx.fillRect(r() * size, r() * size, 2 + r() * 3, 2 + r() * 2);
  }

  return c;
}

function buildDirtTexture(): HTMLCanvasElement {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const r = rand(1337);

  // Stratified sedimentary bands
  for (let y = 0; y < size; y += 8) {
    const shade = r() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.075)';
    ctx.fillStyle = shade;
    ctx.fillRect(0, y, size, 3 + r() * 4);
  }

  // Pebbles & soil grit
  for (let i = 0; i < 520; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 0.8 + r() * 2.2;
    ctx.fillStyle =
      r() > 0.45
        ? `rgba(0,0,0,${0.08 + r() * 0.14})`
        : `rgba(215,200,175,${0.04 + r() * 0.07})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rad * 1.3, rad, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Small embedded stones with highlight
  for (let i = 0; i < 16; i++) {
    const x = r() * size;
    const y = r() * size;
    const rx = 3 + r() * 5;
    const ry = 2 + r() * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,170,158,0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 0.9, ry * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

function buildGrainTexture(): HTMLCanvasElement {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const r = rand(9901);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.floor(r() * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 28;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildMetalDeckTexture(): HTMLCanvasElement {
  const size = 32;
  const [c, ctx] = makeCanvas(size, size);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.2;
  for (let y = 4; y < size; y += 8) {
    for (let x = 4; x < size; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      ctx.beginPath();
      if (diag) {
        ctx.moveTo(x - 2, y - 2);
        ctx.lineTo(x + 2, y + 2);
      } else {
        ctx.moveTo(x + 2, y - 2);
        ctx.lineTo(x - 2, y + 2);
      }
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, size - 1, size, 1);
  return c;
}

export function getProceduralTextures(ctx: CanvasRenderingContext2D): ProceduralTextures {
  if (cached) return cached;
  cached = {
    concrete: ctx.createPattern(buildConcreteTexture(), 'repeat'),
    steel: ctx.createPattern(buildSteelTexture(), 'repeat'),
    dirt: ctx.createPattern(buildDirtTexture(), 'repeat'),
    grain: ctx.createPattern(buildGrainTexture(), 'repeat'),
    metalDeck: ctx.createPattern(buildMetalDeckTexture(), 'repeat'),
  };
  return cached;
}
