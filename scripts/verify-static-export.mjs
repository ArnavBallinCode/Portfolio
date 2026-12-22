import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('out');
const problems = [];
const requireFile = async (relative) => {
  const target = path.resolve(root, relative);
  if (!target.startsWith(root + path.sep)) {
    problems.push(`Invalid export path: ${relative}`);
    return;
  }
  try {
    if (!(await stat(target)).isFile()) problems.push(`Not a file: ${relative}`);
  } catch {
    problems.push(`Missing export: ${relative}`);
  }
};

await Promise.all(['index.html', '404.html', 'robots.txt', 'sitemap.xml', 'manifest.json', 'Arnav_Angarkar_Resume.pdf'].map(requireFile));
const sitemap = await readFile(path.join(root, 'sitemap.xml'), 'utf8');
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
if (!routes.length) problems.push('No routes found in sitemap');
for (const route of routes) {
  const url = new URL(route);
  if (url.origin !== 'https://angarkar.tech') {
    problems.push(`Unexpected sitemap origin: ${route}`);
    continue;
  }
  const routePath = decodeURIComponent(url.pathname).replace(/^\/+|\/+$/g, '');
  await requireFile(path.join(routePath, 'index.html'));
}
const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
for (const icon of manifest.icons ?? []) await requireFile(icon.src.replace(/^\/+/, ''));
const gallery = JSON.parse(await readFile('app/data/gallery.json', 'utf8'));
for (const photo of gallery) {
  await requireFile(path.join('gallery', 'thumbs', photo.place, photo.file));
  await requireFile(path.join('gallery', 'full', photo.place, photo.file));
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Verified ${routes.length} sitemap routes, gallery assets, manifest icons and required static files.`);
}
