import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const charts = JSON.parse(await readFile('app/data/insights.json', 'utf8'));
const chartPaths = new Set(charts.flatMap(post => [post.chartPath, post.secondaryChart?.path]));
const maxWidth = 1200;
const maxHeight = 1600;
let generated = 0;

// Process SVGs one at a time to bound memory use on the build machine as well.
for (const src of chartPaths) {
  if (typeof src !== 'string' || !/^\/?charts\/.+\.svg$/i.test(src)) continue;

  const relative = src.replace(/^\/?charts\//, '');
  if (relative.split('/').includes('..') || relative.includes('\\')) {
    throw new Error(`Invalid chart path: ${src}`);
  }
  const input = path.join('public', 'charts', relative);
  const output = path.join('public', 'chart-previews', `${relative}.webp`);
  const { width, height } = await sharp(input).metadata();
  const density = Math.max(1, Math.floor(72 * Math.min(maxWidth / width, maxHeight / height)));

  await mkdir(path.dirname(output), { recursive: true });
  const preview = await sharp(input, { density })
    .resize({ width: maxWidth, height: maxHeight, fit: 'inside' })
    .flatten({ background: '#ffffff' })
    .webp({ quality: 88 })
    .toFile(output);
  if (preview.width > maxWidth || preview.height > maxHeight) {
    throw new Error(`Chart preview exceeded size limit: ${src}`);
  }
  generated++;
}

console.log(`Generated ${generated} bounded WebP chart previews.`);
