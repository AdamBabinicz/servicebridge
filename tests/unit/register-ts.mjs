import { existsSync, readFileSync, statSync } from 'node:fs'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const EXTENSIONS = ['', '.ts', '.tsx', '.mjs', '.js']

function resolveCandidate(basePath) {
  for (const ext of EXTENSIONS) {
    const candidate = basePath + ext
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href
    }
  }
  const indexCandidate = path.join(basePath, 'index.ts')
  if (existsSync(indexCandidate) && statSync(indexCandidate).isFile()) {
    return pathToFileURL(indexCandidate).href
  }
  return null
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = resolveCandidate(path.join(ROOT, specifier.slice(2)))
      if (target) return { url: target, shortCircuit: true }
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL))
      const target = resolveCandidate(path.resolve(parentDir, specifier))
      if (target) return { url: target, shortCircuit: true }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.ts') && !url.endsWith('.d.ts')) {
      const source = readFileSync(fileURLToPath(url), 'utf8')
      return {
        format: 'module',
        shortCircuit: true,
        source: stripTypeScriptTypes(source, { mode: 'strip', sourceUrl: url }),
      }
    }
    return nextLoad(url, context)
  },
})
