import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const budgets = pkg.bundlesize ?? [];

function parseSizeToBytes(sizeStr) {
  const match = /^(\d+(?:\.\d+)?)\s*(B|kB|MB)$/i.exec(sizeStr.trim());
  if (!match) {
    throw new Error(`Formato de maxSize inválido: "${sizeStr}"`);
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (unit === 'b') return value;
  if (unit === 'kb') return value * 1024;
  if (unit === 'mb') return value * 1024 * 1024;
  return value;
}

function formatKiB(bytes) {
  return `${(bytes / 1024).toFixed(2)} kB`;
}

function globToRegExp(globPattern) {
  const fileNamePattern = path.posix.basename(globPattern);
  const escaped = fileNamePattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

const assetsDir = path.join(rootDir, 'dist', 'assets');
if (!fs.existsSync(assetsDir)) {
  console.error('Erro: diretório dist/assets não encontrado. Execute "vite build" antes.');
  process.exit(1);
}

const assetFiles = fs.readdirSync(assetsDir);
let failed = false;

console.log('\nVerificação de Bundle Budget (Brotli):');
console.log('----------------------------------------------------------------------');

for (const rule of budgets) {
  const regex = globToRegExp(rule.path);
  const maxBytes = parseSizeToBytes(rule.maxSize);
  const matched = assetFiles.filter((file) => regex.test(file));

  if (matched.length === 0) {
    console.error(`[FALHA] Nenhum chunk encontrado para a rota/regra: ${rule.path}`);
    failed = true;
    continue;
  }

  for (const file of matched) {
    const raw = fs.readFileSync(path.join(assetsDir, file));
    const compressed =
      rule.compression === 'brotli'
        ? zlib.brotliCompressSync(raw, {
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
          })
        : raw;

    const sizeBytes = compressed.byteLength;
    const ok = sizeBytes <= maxBytes;
    if (!ok) failed = true;

    const status = ok ? '[OK]' : '[EXCEDIDO]';
    console.log(
      `${status.padEnd(11)} ${file.padEnd(32)} ${formatKiB(sizeBytes).padStart(9)} / ${rule.maxSize}`
    );
  }
}

console.log('----------------------------------------------------------------------');

if (failed) {
  console.error('Build reprovado: orçamento de bundle excedido ou chunk de rota ausente.\n');
  process.exit(1);
}

console.log('Todos os chunks respeitam o orçamento de bundle definido.\n');
