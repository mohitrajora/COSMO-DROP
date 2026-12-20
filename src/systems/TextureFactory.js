import { PLANET_TIERS } from '../config.js';

const textureKey = (tierIndex) => 'cosmo-' + tierIndex;

function rgba(hex, alpha = 1) {
  const value = hex.replace('#', '');
  const number = Number.parseInt(value, 16);
  const red = (number >> 16) & 255;
  const green = (number >> 8) & 255;
  const blue = number & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function drawGlow(ctx, cx, cy, radius, color, strength = 0.34) {
  const glow = ctx.createRadialGradient(cx, cy, radius * 0.48, cx, cy, radius * 1.55);
  glow.addColorStop(0, rgba(color, strength));
  glow.addColorStop(0.55, rgba(color, strength * 0.36));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.55, 0, Math.PI * 2);
  ctx.fill();
}

function drawSphere(ctx, cx, cy, radius, base, accent) {
  const gradient = ctx.createRadialGradient(
    cx - radius * 0.36, cy - radius * 0.42, radius * 0.04,
    cx + radius * 0.12, cy + radius * 0.12, radius * 1.12,
  );
  gradient.addColorStop(0, '#FFFFFF');
  gradient.addColorStop(0.16, base);
  gradient.addColorStop(0.74, base);
  gradient.addColorStop(1, accent);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  const edge = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius * 1.04);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(9,12,34,0.30)');
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawHighlight(ctx, cx, cy, radius) {
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(
    cx - radius * 0.31, cy - radius * 0.42,
    radius * 0.34, radius * 0.19, -0.34, 0, Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
}

function drawSurfaceDetails(ctx, cx, cy, radius, tierIndex, tier) {
  if (tierIndex === 0 || tierIndex >= 9) return;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.985, 0, Math.PI * 2);
  ctx.clip();

  // Small deterministic surface marks add texture without external image assets.
  // The layout is stable between launches so planets never flicker or change shape.
  for (let i = 0; i < 34; i += 1) {
    const angle = (i * 2.3999632297) + (tierIndex * 0.37);
    const distance = radius * (0.16 + (((i * 29) % 71) / 100));
    const x = cx + Math.cos(angle) * distance;
    const y = cy + Math.sin(angle) * distance * 0.86;
    const markRadius = Math.max(0.8, radius * (0.006 + ((i * 7) % 5) * 0.002));
    const light = i % 4 === 0;
    ctx.fillStyle = rgba(light ? '#FFFFFF' : tier.accent, light ? 0.075 : 0.11);
    ctx.beginPath();
    ctx.arc(x, y, markRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  // A soft terminator keeps the lit side and shadow side visually distinct.
  const terminator = ctx.createLinearGradient(cx - radius, cy - radius * 0.25, cx + radius, cy + radius * 0.25);
  terminator.addColorStop(0, 'rgba(255,255,255,0.055)');
  terminator.addColorStop(0.48, 'rgba(255,255,255,0)');
  terminator.addColorStop(1, 'rgba(1,5,18,0.16)');
  ctx.fillStyle = terminator;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.985, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCrater(ctx, x, y, radius, shade) {
  ctx.save();
  const crater = ctx.createRadialGradient(
    x - radius * 0.28, y - radius * 0.32, radius * 0.05,
    x, y, radius,
  );
  crater.addColorStop(0, rgba('#FFFFFF', 0.25));
  crater.addColorStop(0.5, rgba(shade, 0.24));
  crater.addColorStop(1, rgba('#14182E', 0.22));
  ctx.fillStyle = crater;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba('#FFFFFF', 0.16);
  ctx.lineWidth = Math.max(1, radius * 0.13);
  ctx.beginPath();
  ctx.arc(x - radius * 0.08, y - radius * 0.08, radius * 0.82, Math.PI * 1.05, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
}

function drawAsteroid(ctx, cx, cy, r, accent) {
  const craters = [
    [-0.38, -0.22, 0.22], [0.34, -0.37, 0.15],
    [0.42, 0.27, 0.22], [-0.2, 0.42, 0.13],
  ];
  craters.forEach(([x, y, size]) => drawCrater(ctx, cx + x * r, cy + y * r, size * r, accent));
  ctx.fillStyle = rgba(accent, 0.42);
  [[-0.58, 0.03, 0.07], [0.02, -0.64, 0.055], [0.62, -0.02, 0.06], [-0.02, 0.66, 0.05]].forEach(([x, y, s]) => {
    ctx.beginPath();
    ctx.arc(cx + x * r, cy + y * r, r * s, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawMoon(ctx, cx, cy, r, accent) {
  [
    [-0.38, -0.27, 0.2], [0.32, -0.42, 0.12], [0.38, 0.14, 0.24],
    [-0.18, 0.38, 0.14], [-0.57, 0.2, 0.09], [0.04, -0.04, 0.09],
  ].forEach(([x, y, size]) => drawCrater(ctx, cx + x * r, cy + y * r, size * r, accent));
}

function drawMars(ctx, cx, cy, r) {
  const cap = ctx.createLinearGradient(cx, cy - r, cx, cy - r * 0.48);
  cap.addColorStop(0, '#FFF2E7');
  cap.addColorStop(1, rgba('#FFF2E7', 0));
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.72, r * 0.43, r * 0.22, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba('#9E352A', 0.35);
  ctx.lineWidth = Math.max(1, r * 0.055);
  [-0.24, 0.12, 0.42].forEach((offset) => {
    ctx.beginPath();
    ctx.arc(cx + offset * r, cy + 0.25 * r, r * 0.18, 0.15, 2.75);
    ctx.stroke();
  });
}

function drawEarth(ctx, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.985, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#2E8B57';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.86, cy - r * 0.12);
  ctx.bezierCurveTo(cx - r * 0.72, cy - r * 0.8, cx - r * 0.26, cy - r * 0.7, cx - r * 0.17, cy - r * 0.28);
  ctx.bezierCurveTo(cx + r * 0.08, cy - r * 0.19, cx - r * 0.02, cy + r * 0.1, cx - r * 0.31, cy + r * 0.23);
  ctx.bezierCurveTo(cx - r * 0.5, cy + r * 0.54, cx - r * 0.72, cy + r * 0.45, cx - r * 0.86, cy - r * 0.12);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + r * 0.08, cy - r * 0.82);
  ctx.bezierCurveTo(cx + r * 0.68, cy - r * 0.78, cx + r * 0.78, cy - r * 0.26, cx + r * 0.45, cy - r * 0.02);
  ctx.bezierCurveTo(cx + r * 0.64, cy + r * 0.29, cx + r * 0.35, cy + r * 0.75, cx + r * 0.02, cy + r * 0.61);
  ctx.bezierCurveTo(cx - r * 0.06, cy + r * 0.22, cx + r * 0.2, cy + r * 0.08, cx + r * 0.08, cy - r * 0.82);
  ctx.fill();

  ctx.strokeStyle = rgba('#FFFFFF', 0.55);
  ctx.lineWidth = Math.max(2, r * 0.06);
  ctx.lineCap = 'round';
  [-0.25, 0.32].forEach((offset) => {
    ctx.beginPath();
    ctx.ellipse(cx + offset * r, cy - r * 0.02, r * 0.73, r * 0.12, -0.48, 0.1, 2.4);
    ctx.stroke();
  });
  ctx.restore();
}

function drawNeptune(ctx, cx, cy, r, accent) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.98, 0, Math.PI * 2);
  ctx.clip();
  [ -0.52, -0.16, 0.24, 0.56 ].forEach((offset, index) => {
    ctx.strokeStyle = rgba(index % 2 ? '#A9C6FF' : accent, 0.32);
    ctx.lineWidth = r * (index === 1 ? 0.17 : 0.1);
    ctx.beginPath();
    ctx.ellipse(cx, cy + offset * r, r * 0.92, r * 0.18, 0.08, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();
}

function drawRing(ctx, cx, cy, r, color, alpha = 0.88, width = 0.15) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.3);
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = Math.max(3, r * width);
  ctx.beginPath();
  ctx.ellipse(0, r * 0.05, r * 1.2, r * 0.34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawSaturn(ctx, cx, cy, r, accent) {
  drawRing(ctx, cx, cy, r, accent, 0.95, 0.16);
  ctx.save();
  ctx.strokeStyle = rgba('#FFF2C8', 0.7);
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.04, r * 1.16, r * 0.31, -0.3, Math.PI * 1.02, Math.PI * 1.98);
  ctx.stroke();
  ctx.restore();
}

function drawJupiter(ctx, cx, cy, r, accent) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.985, 0, Math.PI * 2);
  ctx.clip();
  const bands = [
    [-0.63, 0.13, '#F8D3A6'], [-0.34, 0.11, accent],
    [-0.04, 0.15, '#F7D7B2'], [0.31, 0.11, accent], [0.6, 0.13, '#F7D3A8'],
  ];
  bands.forEach(([offset, height, color], index) => {
    ctx.fillStyle = rgba(color, 0.7);
    ctx.beginPath();
    ctx.ellipse(cx, cy + offset * r, r * 1.03, height * r, index % 2 ? -0.04 : 0.04, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#C95B4B';
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.32, cy + r * 0.15, r * 0.2, r * 0.13, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba('#FFE1CB', 0.65);
  ctx.lineWidth = Math.max(1, r * 0.035);
  ctx.stroke();
  ctx.restore();
}

function drawSun(ctx, cx, cy, r, accent) {
  ctx.save();
  for (let i = 0; i < 20; i += 1) {
    const angle = (Math.PI * 2 * i) / 20;
    const inner = r * 1.02;
    const outer = r * (1.16 + (i % 2) * 0.08);
    ctx.strokeStyle = rgba(accent, 0.72);
    ctx.lineWidth = Math.max(2, r * 0.035);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

function drawNeutronStar(ctx, cx, cy, r, accent) {
  ctx.save();
  [1.2, 1.36].forEach((scale, index) => {
    ctx.strokeStyle = rgba(index === 0 ? '#BFFFFF' : accent, index === 0 ? 0.7 : 0.42);
    ctx.lineWidth = Math.max(2, r * (index === 0 ? 0.045 : 0.025));
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
    ctx.stroke();
  });
  const core = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r * 1.1);
  core.addColorStop(0, '#FFFFFF');
  core.addColorStop(0.28, '#9FFFFF');
  core.addColorStop(0.72, '#3A7BFF');
  core.addColorStop(1, '#111B55');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBlackHole(ctx, cx, cy, r, accent) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.34);
  ctx.strokeStyle = '#FF8A3D';
  ctx.lineWidth = r * 0.13;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.22, r * 0.43, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.31, r * 0.49, 0, Math.PI * 0.05, Math.PI * 1.05);
  ctx.stroke();
  ctx.restore();

  const core = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.28, r * 0.03, cx, cy, r * 0.9);
  core.addColorStop(0, '#24202F');
  core.addColorStop(0.42, '#090812');
  core.addColorStop(1, '#000000');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
}

function drawTierDetails(ctx, cx, cy, r, tier) {
  switch (tier.style) {
    case 'stardust': {
      ctx.save();
      ctx.fillStyle = '#FFF9D8';
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * i) / 8;
        const radius = i % 2 === 0 ? r * 0.78 : r * 0.28;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'asteroid': drawAsteroid(ctx, cx, cy, r, tier.accent); break;
    case 'moon': drawMoon(ctx, cx, cy, r, tier.accent); break;
    case 'mars': drawMars(ctx, cx, cy, r); break;
    case 'earth': drawEarth(ctx, cx, cy, r); break;
    case 'neptune': drawNeptune(ctx, cx, cy, r, tier.accent); break;
    case 'saturn': drawSaturn(ctx, cx, cy, r, tier.accent); break;
    case 'jupiter': drawJupiter(ctx, cx, cy, r, tier.accent); break;
    case 'sun': drawSun(ctx, cx, cy, r, tier.accent); break;
    case 'neutron': drawNeutronStar(ctx, cx, cy, r, tier.accent); break;
    case 'blackhole': drawBlackHole(ctx, cx, cy, r, tier.accent); break;
    default: break;
  }
}

function drawTierTexture(scene, tier, tierIndex) {
  const key = textureKey(tierIndex);
  if (scene.textures.exists(key)) return;

  const radius = tier.r;
  const padding = Math.max(18, Math.ceil(radius * 0.22));
  const size = Math.ceil(radius * 2 + padding * 2);
  const texture = scene.textures.createCanvas(key, size, size);
  const ctx = texture.getContext();
  const cx = size / 2;
  const cy = size / 2;

  drawGlow(ctx, cx, cy, radius, tier.accent, tierIndex >= 8 ? 0.55 : 0.3);
  if (tier.style === 'saturn') drawRing(ctx, cx, cy, radius, tier.accent, 0.82, 0.12);

  if (tier.style !== 'neutron' && tier.style !== 'blackhole') {
    drawSphere(ctx, cx, cy, radius, tier.color, tier.accent);
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.985, 0, Math.PI * 2);
  ctx.clip();
  drawTierDetails(ctx, cx, cy, radius, tier);
  ctx.restore();

  if (tier.style === 'saturn') {
    ctx.save();
    ctx.strokeStyle = rgba('#FFF1C7', 0.9);
    ctx.lineWidth = Math.max(2, radius * 0.04);
    ctx.translate(cx, cy);
    ctx.rotate(-0.3);
    ctx.beginPath();
    ctx.ellipse(0, radius * 0.05, radius * 1.2, radius * 0.34, 0, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
    ctx.restore();
  }

  if (tier.style !== 'neutron' && tier.style !== 'blackhole') {
    drawHighlight(ctx, cx, cy, radius);
    drawSurfaceDetails(ctx, cx, cy, radius, tierIndex, tier);
  }

  if (tier.style === 'blackhole') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(0.3);
    ctx.strokeStyle = rgba('#B14CFF', 0.76);
    ctx.lineWidth = Math.max(3, radius * 0.035);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.24, radius * 0.45, 0, Math.PI * 1.08, Math.PI * 1.94);
    ctx.stroke();
    ctx.restore();
  }

  texture.refresh();
}

export function createPlanetTextures(scene) {
  PLANET_TIERS.forEach((tier, index) => drawTierTexture(scene, tier, index));
  return PLANET_TIERS.map((tier, index) => ({
    key: textureKey(index),
    name: tier.name,
    radius: tier.r,
  }));
}
