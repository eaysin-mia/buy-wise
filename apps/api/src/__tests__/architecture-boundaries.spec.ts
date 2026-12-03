import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CURRENT_FILE = fileURLToPath(import.meta.url);
const API_SRC_DIR = resolve(dirname(CURRENT_FILE), '..');
const REPO_ROOT = resolve(API_SRC_DIR, '../../..');
const DTOS_DIR = join(REPO_ROOT, 'packages/dtos');
const DTOS_SRC_DIR = join(DTOS_DIR, 'src');
const UI_SRC_DIR = join(REPO_ROOT, 'packages/ui/src');
const WEB_DIR = join(REPO_ROOT, 'apps/web');

function walkFiles(
  dir: string,
  opts?: {
    extensions?: readonly string[];
    ignoreDirs?: ReadonlySet<string>;
  },
): string[] {
  const extensions = opts?.extensions ?? ['.ts', '.tsx'];
  const ignoreDirs =
    opts?.ignoreDirs ?? new Set(['node_modules', 'dist', '.next', '.turbo']);

  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }

  const results: string[] = [];
  for (const entry of entries) {
    if (ignoreDirs.has(entry)) continue;
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...walkFiles(fullPath, opts));
    } else if (extensions.some((ext) => entry.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results;
}

function extractImportSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const staticImportRe =
    /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const dynamicImportRe = /import\(\s*['"]([^'"]+)['"]\s*\)/g;

  for (const match of source.matchAll(staticImportRe)) {
    const spec = match[1];
    if (spec) specifiers.push(spec);
  }
  for (const match of source.matchAll(dynamicImportRe)) {
    const spec = match[1];
    if (spec) specifiers.push(spec);
  }
  return specifiers;
}

function collectViolations(
  files: readonly string[],
  check: (
    file: string,
    content: string,
    imports: readonly string[],
  ) => string[],
): string[] {
  const violations: string[] = [];
  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    const imports = extractImportSpecifiers(content);
    for (const msg of check(file, content, imports)) {
      violations.push(`${relative(REPO_ROOT, file)}: ${msg}`);
    }
  }
  return violations;
}

function getModuleName(filePath: string): string | null {
  const rel = relative(join(API_SRC_DIR, 'modules'), filePath);
  if (rel.startsWith('..')) return null;
  return rel.split('/')[0] ?? null;
}

describe('Architecture Boundaries (Backend 4-Layer & Monorepo Leaf Invariants)', () => {
  const apiSrcFiles = walkFiles(API_SRC_DIR, { extensions: ['.ts'] });
  const modulesDir = join(API_SRC_DIR, 'modules');
  const moduleNames = readdirSync(modulesDir).filter((name) =>
    statSync(join(modulesDir, name)).isDirectory(),
  );

  it('enforces pure domain/ layers inside modules/*/domain (no NestJS, mongoose, express, infra side-effects, or repositories)', () => {
    const domainFiles = moduleNames.flatMap((mod) =>
      walkFiles(join(modulesDir, mod, 'domain'), { extensions: ['.ts'] }),
    );
    expect(domainFiles.length).toBeGreaterThan(0);

    const violations = collectViolations(domainFiles, (_file, _src, imports) =>
      imports
        .filter(
          (spec) =>
            spec === '@nestjs/common' ||
            spec.startsWith('@nestjs/') ||
            spec === 'mongoose' ||
            spec.startsWith('mongoose/') ||
            spec === 'express' ||
            spec.includes('/repositories/') ||
            spec.includes('/application/') ||
            spec.includes('safe-fetcher') ||
            spec.includes('rate-limit') ||
            spec.includes('transaction.service'),
        )
        .map((spec) => `forbidden import "${spec}" in domain/`),
    );

    expect(violations).toEqual([]);
  });

  it('enforces module-scoped application/ layers (no mongoose or cross-module repositories/)', () => {
    const appFiles = moduleNames.flatMap((mod) =>
      walkFiles(join(modulesDir, mod, 'application'), { extensions: ['.ts'] }),
    );
    expect(appFiles.length).toBeGreaterThan(0);

    const violations = collectViolations(appFiles, (file, _src, imports) => {
      const currentModule = getModuleName(file);
      const bad: string[] = [];
      for (const spec of imports) {
        if (spec === 'mongoose' || spec.startsWith('mongoose/')) {
          bad.push(`forbidden mongoose import "${spec}" in application/`);
        }
        if (spec.includes('/repositories/')) {
          if (spec.startsWith('#modules/')) {
            const targetMod = spec.slice('#modules/'.length).split('/')[0];
            if (targetMod !== currentModule) {
              bad.push(
                `cross-module repository import "${spec}" from "${currentModule}"`,
              );
            }
          } else if (spec.startsWith('../..')) {
            bad.push(
              `cross-module relative repository import "${spec}" in application/`,
            );
          }
        }
      }
      return bad;
    });

    expect(violations).toEqual([]);
  });

  it('keeps HTTP controllers thin (zero domain/, repositories/, or TransactionService imports)', () => {
    const controllerFiles = apiSrcFiles.filter((f) =>
      f.endsWith('.controller.ts'),
    );
    expect(controllerFiles.length).toBeGreaterThan(0);

    const violations = collectViolations(
      controllerFiles,
      (file, _src, imports) => {
        const isFeatureController = getModuleName(file) !== null;
        return imports
          .filter(
            (spec) =>
              spec.includes('/domain/') ||
              spec.includes('/repositories/') ||
              (isFeatureController &&
                (spec === 'mongoose' || spec.startsWith('mongoose/'))) ||
              spec.includes('transaction.service'),
          )
          .map((spec) => `forbidden import "${spec}" in controller`);
      },
    );

    expect(violations).toEqual([]);
  });

  it('keeps repositories private to their owning @Module and forbids modules/*/index.ts barrels', () => {
    const moduleFiles = moduleNames.map((mod) =>
      join(modulesDir, mod, `${mod}.module.ts`),
    );

    const exportViolations = collectViolations(
      moduleFiles,
      (_file, content) => {
        const exportsBlockMatch = content.match(/exports\s*:\s*\[([\s\S]*?)\]/);
        if (!exportsBlockMatch?.[1]) return [];
        const bad: string[] = [];
        const repoTokens = exportsBlockMatch[1].match(/\b\w*Repository\b/g);
        if (repoTokens) {
          bad.push(`exports repository class(es): ${repoTokens.join(', ')}`);
        }
        return bad;
      },
    );
    expect(exportViolations).toEqual([]);

    const barrelFiles = walkFiles(modulesDir, { extensions: ['.ts'] }).filter(
      (file) => file.endsWith('/index.ts'),
    );
    expect(barrelFiles.map((f) => relative(REPO_ROOT, f))).toEqual([]);
  });

  it('keeps infra/ free of modules/* imports, process.env confined to infra/env.ts, and zero unsafe casts in apps/api/src', () => {
    const infraFiles = walkFiles(join(API_SRC_DIR, 'infra'), {
      extensions: ['.ts'],
    });
    const infraViolations = collectViolations(
      infraFiles,
      (_file, _src, imports) =>
        imports
          .filter(
            (spec) =>
              spec.startsWith('#modules/') || spec.includes('/modules/'),
          )
          .map((spec) => `infra imports feature module "${spec}"`),
    );
    expect(infraViolations).toEqual([]);

    const processEnvRe = new RegExp(`\\b${['process', 'env'].join('\\.')}\\b`);
    const envViolations = collectViolations(
      apiSrcFiles.filter(
        (f) => f !== CURRENT_FILE && !f.endsWith('/infra/env.ts'),
      ),
      (_file, content) =>
        processEnvRe.test(content) ? ['reads process.env outside env.ts'] : [],
    );
    expect(envViolations).toEqual([]);

    const unsafeCastRe = new RegExp(
      `\\b(?:${['as', 'unknown', 'as'].join('\\s+')}|${['as', 'any'].join('\\s+')})\\b`,
    );
    const castViolations = collectViolations(
      apiSrcFiles.filter((f) => f !== CURRENT_FILE),
      (_file, content) =>
        unsafeCastRe.test(content)
          ? ['contains unsafe "as any" / "as unknown as" cast']
          : [],
    );
    expect(castViolations).toEqual([]);

    const rawKindRe = new RegExp(
      `['"](?:${['SERVICE_UNAVAILABLE', 'BAD_GATEWAY', 'RATE_LIMITED', 'UNPROCESSABLE'].join('|')})['"]`,
    );
    const rawKindViolations = collectViolations(
      apiSrcFiles.filter(
        (f) =>
          !f.includes('/__tests__/') &&
          !f.endsWith('/errors/app-domain.error.ts'),
      ),
      (_file, content) =>
        rawKindRe.test(content)
          ? [
              'uses raw AppErrorKind string literal; use typed domain error classes or AppErrorKind.*',
            ]
          : [],
    );
    expect(rawKindViolations).toEqual([]);
  });

  it('enforces @buywise/dtos leaf invariants and zero wildcard package exports or cross-subpath re-exports', () => {
    const dtosPkgJson = JSON.parse(
      readFileSync(join(DTOS_DIR, 'package.json'), 'utf8'),
    ) as { exports?: Record<string, unknown> };
    const exportKeys = Object.keys(dtosPkgJson.exports ?? {});
    expect(exportKeys.some((k) => k.includes('*'))).toBe(false);

    const dtoFiles = walkFiles(DTOS_SRC_DIR, { extensions: ['.ts'] });
    expect(dtoFiles.length).toBeGreaterThan(0);

    const crossSubpathReExportRe =
      /export\s+(?:\*|\{[\s\S]*?\})\s+from\s+['"]\.\.\/[^/]+\//;
    const violations = collectViolations(dtoFiles, (file, src, imports) => {
      const bad = imports
        .filter(
          (spec) =>
            spec === '@buywise/dtos' ||
            spec.startsWith('@buywise/dtos/') ||
            spec.startsWith('@nestjs/') ||
            spec === 'mongoose' ||
            spec.startsWith('mongoose/') ||
            spec === 'mongodb' ||
            spec.startsWith('mongodb/') ||
            spec === 'next' ||
            spec.startsWith('next/') ||
            spec === 'react' ||
            spec.startsWith('react/') ||
            spec.startsWith('@workspace/ui') ||
            spec.includes('/apps/'),
        )
        .map((spec) => `forbidden import "${spec}" in packages/dtos`);

      const relToDtosSrc = relative(DTOS_SRC_DIR, file);
      if (relToDtosSrc.includes('/') && crossSubpathReExportRe.test(src)) {
        bad.push('cross-subpath re-export is forbidden inside packages/dtos');
      }
      return bad;
    });
    expect(violations).toEqual([]);
  });

  it('enforces @workspace/ui leaf invariants (no apps/*, @buywise/dtos, next/*, mongoose, or @nestjs/*)', () => {
    const uiFiles = walkFiles(UI_SRC_DIR, { extensions: ['.ts', '.tsx'] });
    expect(uiFiles.length).toBeGreaterThan(0);

    const violations = collectViolations(uiFiles, (_file, _src, imports) =>
      imports
        .filter(
          (spec) =>
            spec.startsWith('@buywise/dtos') ||
            spec === 'next' ||
            spec.startsWith('next/') ||
            spec === 'mongoose' ||
            spec.startsWith('mongoose/') ||
            spec.startsWith('@nestjs/') ||
            spec.includes('/apps/'),
        )
        .map((spec) => `forbidden import "${spec}" in packages/ui`),
    );
    expect(violations).toEqual([]);
  });

  it('enforces apps/web boundaries (no mongoose, @nestjs/*, or process.env outside lib/env.ts and next.config.ts)', () => {
    const webFiles = walkFiles(WEB_DIR, {
      extensions: ['.ts', '.tsx', '.mts', '.mjs'],
      ignoreDirs: new Set([
        'node_modules',
        'dist',
        '.next',
        '.turbo',
        'test-results',
      ]),
    });
    expect(webFiles.length).toBeGreaterThan(0);

    const processEnvRe = new RegExp(`\\b${['process', 'env'].join('\\.')}\\b`);
    const violations = collectViolations(webFiles, (file, content, imports) => {
      const bad: string[] = [];
      for (const spec of imports) {
        if (
          spec === 'mongoose' ||
          spec.startsWith('mongoose/') ||
          spec.startsWith('@nestjs/')
        ) {
          bad.push(`forbidden backend import "${spec}" in apps/web`);
        }
      }
      const rel = relative(WEB_DIR, file);
      if (
        rel !== 'lib/env.ts' &&
        rel !== 'next.config.ts' &&
        rel !== 'playwright.config.ts' &&
        !rel.startsWith('e2e/') &&
        processEnvRe.test(content)
      ) {
        bad.push('reads process.env outside lib/env.ts or next.config.ts');
      }
      return bad;
    });

    expect(violations).toEqual([]);
  });
});
