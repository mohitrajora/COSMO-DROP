import { readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve, relative } from 'node:path';

const DIST_DIR = resolve(process.cwd(), 'dist');
const INDEX_FILE = join(DIST_DIR, 'index.html');
const MAX_TOTAL_BYTES = 5_000_000;
const MAX_FILE_COUNT = 1500;

async function walk(directory) {
  const results = [];
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const absolutePath = join(directory, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error('Symbolic links are not allowed in the upload bundle: ' + relative(DIST_DIR, absolutePath));
    }
    if (entry.isDirectory()) {
      results.push(...await walk(absolutePath));
      continue;
    }
    if (entry.isFile()) {
      results.push({
        path: absolutePath,
        relativePath: relative(DIST_DIR, absolutePath).replaceAll('\\', '/'),
        bytes: (await stat(absolutePath)).size,
      });
    }
  }
  return results;
}

try {
  const files = await walk(DIST_DIR);
  if (!files.some((file) => file.relativePath === 'index.html')) {
    throw new Error('dist/index.html is missing; the archive would not have a root entry point.');
  }
  if (files.length > MAX_FILE_COUNT) {
    throw new Error('Upload bundle has ' + files.length + ' files; the CrazyGames file-count limit is ' + MAX_FILE_COUNT + '.');
  }

  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  if (totalBytes >= MAX_TOTAL_BYTES) {
    throw new Error(
      'Upload bundle is ' + totalBytes + ' bytes (' + (totalBytes / 1024 / 1024).toFixed(2)
      + ' MB); project release limit is strictly below 5 MB.',
    );
  }

  const sourceMaps = files.filter((file) => file.relativePath.endsWith('.map'));
  if (sourceMaps.length > 0) {
    throw new Error('Source maps must not be shipped: ' + sourceMaps.map((file) => file.relativePath).join(', '));
  }

  const scripts = files.filter((file) => file.relativePath.endsWith('.js'));
  if (scripts.length === 0) {
    throw new Error('No JavaScript bundle was generated.');
  }

  const html = await readFile(INDEX_FILE, 'utf8');
  const sdkScriptUrl = 'src="https://sdk.crazygames.com/crazygames-sdk-v3.js"';
  const sdkUrlIndex = html.indexOf(sdkScriptUrl);
  const sdkTagStart = sdkUrlIndex >= 0 ? html.lastIndexOf('<script', sdkUrlIndex) : -1;
  const sdkTagEnd = sdkUrlIndex >= 0 ? html.indexOf('</script>', sdkUrlIndex) : -1;
  const headStart = html.indexOf('<head');
  const headEnd = html.indexOf('</head>');
  const gameModuleIndex = html.indexOf('type="module"');
  if (
    sdkUrlIndex < 0
    || sdkTagStart < headStart
    || sdkTagEnd < 0
    || sdkTagEnd > headEnd
    || gameModuleIndex < 0
    || sdkTagStart > gameModuleIndex
  ) {
    throw new Error('The CrazyGames SDK v3 must be loaded by a script element in the document head before the game module.');
  }

  const htmlReferences = [...html.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)]
    .map((match) => match[1]);
  const nonRelativeReferences = htmlReferences.filter((reference) =>
    reference !== 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
    && (reference.startsWith('/') || /^https?:\/\//i.test(reference)),
  );
  if (nonRelativeReferences.length > 0) {
    throw new Error('Built HTML contains non-relative bundle references: ' + nonRelativeReferences.join(', '));
  }

  const entryReferencesBundle = htmlReferences.some((reference) =>
    reference.startsWith('./') && reference.endsWith('.js'),
  );
  if (!entryReferencesBundle) {
    throw new Error('The root index.html does not reference a relative JavaScript bundle.');
  }

  // Browser game bundles must not retain npm-style bare imports such as
  // "phaser". CrazyGames serves the ZIP as static files and does not resolve
  // package names through Node.js or a bundler at runtime.
  const bareImportPattern = /\\b(?:from\\s*|import\\s*\\()\\s*(['"])(?![./]|https?:\\/\\/|data:)[^'"]+\\1/g;
  const unresolvedBareImports = [];
  for (const script of scripts) {
    const source = await readFile(script.path, 'utf8');
    if (bareImportPattern.test(source)) unresolvedBareImports.push(script.relativePath);
    bareImportPattern.lastIndex = 0;
  }
  if (unresolvedBareImports.length > 0) {
    throw new Error(
      'Browser bundles contain unresolved bare module imports: '
      + unresolvedBareImports.join(', ')
      + '. Rebuild with dependencies bundled for the browser.',
    );
  }

  const jsBytes = scripts.reduce((sum, file) => sum + file.bytes, 0);
  console.log('[release-qa] PASS: dist/index.html exists at archive root.');
  console.log('[release-qa] PASS: all HTML asset references are relative.');
  console.log('[release-qa] PASS: official CrazyGames SDK v3 loader is present.');
  console.log('[release-qa] PASS: no source maps or symlinks are included.');
  console.log('[release-qa] File count: ' + files.length + '/' + MAX_FILE_COUNT);
  console.log('[release-qa] JavaScript: ' + (jsBytes / 1024).toFixed(1) + ' KiB across ' + scripts.length + ' file(s).');
  console.log('[release-qa] Total dist size: ' + (totalBytes / 1_000_000).toFixed(2) + ' MB / 5.00 MB.');
} catch (error) {
  console.error('[release-qa] FAIL: ' + (error?.message ?? String(error)));
  process.exitCode = 1;
}
