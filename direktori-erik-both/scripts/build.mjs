import { readFile, writeFile, mkdir, rm, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const root = process.cwd();
const src = join(root, 'src');
const out = join(root, 'dist');

async function ensureDir(file) { await mkdir(dirname(file), { recursive: true }); }
async function writeOut(relative, content) {
  const target = join(out, relative);
  await ensureDir(target);
  await writeFile(target, content);
}

// Menghapus komentar JavaScript tanpa mengubah isi string/template literal.
// Ini bukan obfuscator; bundling membuat implementasi frontend menjadi satu file.
function stripJsComments(input) {
  let out = '', i = 0, state = 'code';
  while (i < input.length) {
    const c = input[i], n = input[i + 1];
    if (state === 'single' || state === 'double') {
      out += c;
      if (c === '\\') { out += n ?? ''; i += 2; continue; }
      if ((state === 'single' && c === "'") || (state === 'double' && c === '"')) state = 'code';
      i++; continue;
    }
    if (state === 'template') {
      out += c;
      if (c === '\\') { out += n ?? ''; i += 2; continue; }
      if (c === '`') state = 'code';
      i++; continue;
    }
    if (c === "'") { state = 'single'; out += c; i++; continue; }
    if (c === '"') { state = 'double'; out += c; i++; continue; }
    if (c === '`') { state = 'template'; out += c; i++; continue; }
    if (c === '/' && n === '/') {
      i += 2;
      while (i < input.length && input[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }
    out += c; i++;
  }
  return out;
}

function minifyCss(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const html = await readFile(join(src, 'index.html'), 'utf8');
const css = await readFile(join(src, 'assets/css/style.css'), 'utf8');
const config = await readFile(join(src, 'assets/js/tailwind.config.js'), 'utf8');
const data = await readFile(join(src, 'assets/js/data.js'), 'utf8');
const app = await readFile(join(src, 'assets/js/app.js'), 'utf8');

await writeOut('index.html', html);
await writeOut('404.html', await readFile(join(src, '404.html'), 'utf8'));
await writeOut('assets/css/style.min.css', minifyCss(css));
await writeOut('assets/js/tailwind.config.js', stripJsComments(config));
let bundledJs = stripJsComments(data + '\n' + app);
try {
  const { minify } = await import('terser');
  const result = await minify(bundledJs, { compress: true, mangle: true, format: { comments: false } });
  if (result.code) bundledJs = result.code;
} catch {
  console.warn('Terser tidak tersedia; menggunakan bundle tanpa komentar sebagai fallback.');
}
await writeOut('assets/js/app.bundle.js', bundledJs);

// Halaman indeks netral mencegah directory listing pada Live Server dan hosting statis.
const folderIndex = '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not Found</title><body><h1>404 - Not Found</h1><p>Resource tidak tersedia.</p></body></html>';
for (const path of ['assets/index.html', 'assets/css/index.html', 'assets/js/index.html']) {
  await writeOut(path, folderIndex);
}
console.log('Build selesai: dist/');
