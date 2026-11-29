import { fmtDuration, type Period, type Stats } from './stats';

export interface TasteCardData {
  eyebrow: string;
  title: string;
  subtitle: string;
  filename: string;
  tiles: { label: string; value: string; sub?: string }[];
  topGenres: { label: string; count: number; pct: number }[];
  highlights: { label: string; value: string }[];
  insight?: string;
}

/** Pure data builder for the shareable CineVisto Wrapped / Taste Card PNG. */
export function buildTasteCardData(stats: Stats, period: Period, userName?: string): TasteCardData {
  const isAll = period === 'all';
  const eyebrow = isAll ? 'CINEVISTO · TASTE CARD' : `CINEVISTO WRAPPED · ${period}`;
  const title = userName?.trim() ? `${userName.trim()}'s ${isAll ? 'Cinema Profile' : `${period} in Film & TV`}` : (isAll ? 'My Cinema Profile' : `${period} in Film & TV`);
  const subtitle = `${stats.total} titles in library · ${stats.byStatus.watched} watched · ${stats.byStatus.plan} planned`;
  const filename = isAll ? 'cinevisto-taste-card.png' : `cinevisto-wrapped-${period}.png`;

  const avgVal = stats.avgRating !== null ? `${stats.avgRating.toFixed(1)}/10` : '—';
  const vsSub = stats.vsImdb !== null
    ? `${stats.vsImdb >= 0 ? '+' : ''}${stats.vsImdb.toFixed(1)} vs ${stats.crowdSource}`
    : `${stats.ratedCount} rated`;

  const tiles = [
    {
      label: isAll ? 'WATCHED ALL TIME' : `WATCHED IN ${period}`,
      value: String(stats.watchedInPeriod),
      sub: isAll ? `${stats.last30} in last 30 days` : `${stats.avgPerMonth}/mo avg`,
    },
    {
      label: 'TIME WATCHED',
      value: fmtDuration(stats.minutesWatched),
      sub: `${(stats.minutesWatched / 60 / 24).toFixed(1)} days`,
    },
    {
      label: 'AVERAGE RATING',
      value: avgVal,
      sub: vsSub,
    },
    {
      label: 'LONGEST STREAK',
      value: `${stats.longestStreakWeeks} wk`,
      sub: stats.streakWeeks > 0 ? `${stats.streakWeeks} wk active` : 'weekly streak',
    },
  ];

  const top3 = stats.genres.slice(0, 4);
  const maxG = Math.max(1, ...top3.map((g) => g.value));
  const topGenres = top3.map((g) => ({
    label: g.label,
    count: g.value,
    pct: Math.round((g.value / maxG) * 100),
  }));

  const highlights: { label: string; value: string }[] = [];
  if (stats.favouriteGenre) highlights.push({ label: 'Highest-rated genre', value: stats.favouriteGenre });
  if (stats.decades[0]) highlights.push({ label: 'Top decade', value: stats.decades[0].label });
  if (stats.countries[0]) highlights.push({ label: 'Top country', value: stats.countries[0].label });
  if (stats.peakMonth && stats.peakMonth.value > 0) {
    highlights.push({ label: 'Peak month', value: `${stats.peakMonth.label} (${stats.peakMonth.value})` });
  }

  return {
    eyebrow,
    title,
    subtitle,
    filename,
    tiles,
    topGenres,
    highlights: highlights.slice(0, 4),
    insight: stats.insights[0],
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines = 2): number {
  const words = text.split(/\s+/);
  let line = '';
  let lines = 0;
  let curY = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines++;
      if (lines >= maxLines) {
        ctx.fillText(`${line}…`, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = w;
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

/**
 * Renders a 1080×1350 dark cinematic PNG card completely client-side (zero server calls).
 */
export async function renderTasteCardPng(data: TasteCardData): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background
  ctx.fillStyle = '#09090d';
  ctx.fillRect(0, 0, W, H);

  // Subtle pink ambient glow top-right & bottom-left
  const g1 = ctx.createRadialGradient(W * 0.85, H * 0.12, 10, W * 0.85, H * 0.12, 520);
  g1.addColorStop(0, 'rgba(212, 55, 149, 0.28)');
  g1.addColorStop(1, 'rgba(212, 55, 149, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(W * 0.15, H * 0.88, 10, W * 0.15, H * 0.88, 460);
  g2.addColorStop(0, 'rgba(139, 92, 246, 0.18)');
  g2.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // Top accent bar
  const bar = ctx.createLinearGradient(72, 0, W - 72, 0);
  bar.addColorStop(0, '#d43795');
  bar.addColorStop(1, '#f472b6');
  ctx.fillStyle = bar;
  roundRect(ctx, 72, 68, 120, 8, 4);
  ctx.fill();

  // Eyebrow + title + subtitle
  ctx.fillStyle = '#f472b6';
  ctx.font = '700 24px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillText(data.eyebrow, 72, 124);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 54px ui-sans-serif, system-ui, -apple-system, sans-serif';
  const afterTitle = wrapText(ctx, data.title, 72, 194, W - 144, 66, 2);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillText(data.subtitle, 72, afterTitle + 6);

  // 2x2 Hero Tiles
  let y = afterTitle + 54;
  const gap = 24;
  const tileW = (W - 144 - gap) / 2;
  const tileH = 186;
  data.tiles.forEach((t, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const tx = 72 + col * (tileW + gap);
    const ty = y + row * (tileH + gap);

    ctx.fillStyle = '#12121a';
    roundRect(ctx, tx, ty, tileW, tileH, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 20px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.fillText(t.label, tx + 32, ty + 48);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(t.value, tx + 32, ty + 118);

    if (t.sub) {
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '500 21px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.fillText(t.sub, tx + 32, ty + 158);
    }
  });

  y += tileH * 2 + gap + 36;

  // Top Genres Panel
  if (data.topGenres.length > 0) {
    const panelH = 84 + data.topGenres.length * 64;
    ctx.fillStyle = '#12121a';
    roundRect(ctx, 72, y, W - 144, panelH, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 20px ui-sans-serif, system-ui, -apple-system, sans-serif';
    ctx.fillText('TOP GENRES', 104, y + 48);

    data.topGenres.forEach((g, idx) => {
      const gy = y + 86 + idx * 64;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 24px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.fillText(g.label, 104, gy);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
      const countText = String(g.count);
      const cw = ctx.measureText(countText).width;
      ctx.fillText(countText, W - 104 - cw, gy);

      const barW = W - 208;
      ctx.fillStyle = '#1e1e2c';
      roundRect(ctx, 104, gy + 14, barW, 12, 6);
      ctx.fill();

      ctx.fillStyle = bar;
      roundRect(ctx, 104, gy + 14, Math.max(16, (barW * g.pct) / 100), 12, 6);
      ctx.fill();
    });

    y += panelH + 28;
  }

  // Highlights chips
  if (data.highlights.length > 0) {
    const hw = (W - 144 - gap) / 2;
    const hh = 86;
    data.highlights.slice(0, 4).forEach((h, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const hx = 72 + col * (hw + gap);
      const hy = y + row * (hh + 16);

      ctx.fillStyle = '#12121a';
      roundRect(ctx, hx, hy, hw, hh, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 18px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.fillText(h.label.toUpperCase(), hx + 24, hy + 34);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 26px ui-sans-serif, system-ui, -apple-system, sans-serif';
      ctx.fillText(h.value, hx + 24, hy + 68);
    });
  }

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '600 22px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillText('Tracked privately on CineVisto', 72, H - 56);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png');
  });
}
