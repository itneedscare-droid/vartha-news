import { readFileSync } from 'fs';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

/**
 * Loads a TypeScript module in Node.js portably.
 *
 * Works across all Node versions (including Node 20 in CI) by utilizing
 * the repository's installed TypeScript compiler (typescript package)
 * to transpile the TypeScript source to ESNext JavaScript in-memory,
 * and dynamically importing it via a base64 data URL.
 *
 * @param {string} specifier Relative path or module specifier to the .ts file
 * @param {string} importMetaUrl import.meta.url of the calling test file
 * @returns {Promise<any>} The imported module namespace
 */
export async function loadTsModule(specifier, importMetaUrl) {
  let targetPath;
  if (importMetaUrl) {
    targetPath = fileURLToPath(new URL(specifier, importMetaUrl));
  } else {
    targetPath = resolve(process.cwd(), specifier);
  }

  // If already a JS file, import directly
  if (!targetPath.endsWith('.ts') && !targetPath.endsWith('.tsx')) {
    const targetUrl = importMetaUrl ? new URL(specifier, importMetaUrl).href : targetPath;
    return await import(targetUrl);
  }

  // Transpile TypeScript source to ES module using repository's installed typescript compiler
  const ts = (await import('typescript')).default || (await import('typescript'));
  const tsSource = readFileSync(targetPath, 'utf8');
  const transpiled = ts.transpileModule(tsSource, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: targetPath,
  });

  const base64 = Buffer.from(transpiled.outputText, 'utf8').toString('base64');
  return await import(`data:text/javascript;base64,${base64}`);
}
