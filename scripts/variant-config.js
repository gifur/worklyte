import fs from 'fs'
import path from 'path'

export function getVariantPaths(projectRoot) {
  return {
    localSpecConfigPath: path.join(projectRoot, 'config', 'spec.local.json'),
    generatedVariantPath: path.join(projectRoot, 'app', 'variant.local.json')
  }
}

function parseRepoUrl(repoUrl) {
  const parsed = new URL(repoUrl)
  const segments = parsed.pathname.replace(/\.git$/i, '').split('/').filter(Boolean)
  const repo = segments.pop()
  const owner = segments.pop()
  if (!owner || !repo) throw new Error('spec.local.json repoUrl must include owner/repo')
  return {
    owner,
    repo,
    repoUrl: parsed.toString().replace(/\.git$/i, ''),
    apiBaseUrl: `${parsed.origin}/api/v5`
  }
}

export function readSpecConfig(projectRoot) {
  const { localSpecConfigPath } = getVariantPaths(projectRoot)
  if (!fs.existsSync(localSpecConfigPath)) {
    throw new Error('Missing config/spec.local.json for spec mode. Copy config/spec.local.example.json and fill local-only values.')
  }

  const config = JSON.parse(fs.readFileSync(localSpecConfigPath, 'utf-8'))
  const author = String(config.author || '').trim()
  const repoUrl = String(config.repoUrl || config.updateSource?.repoUrl || '').trim()
  const homepageUrl = String(config.homepageUrl || '').trim()
  if (!author) throw new Error('config/spec.local.json is missing author')
  if (!repoUrl) throw new Error('config/spec.local.json is missing repoUrl')
  if (!homepageUrl) throw new Error('config/spec.local.json is missing homepageUrl')

  const parsedRepo = parseRepoUrl(repoUrl)
  return {
    variant: 'spec',
    author,
    showDonation: false,
    updateSupported: false,
    offlineUpdateSupported: true,
    homepageUrl,
    repoUrl: parsedRepo.repoUrl,
    updateSource: {
      owner: String(config.updateSource?.owner || parsedRepo.owner).trim(),
      repo: String(config.updateSource?.repo || parsedRepo.repo).trim(),
      repoUrl: parsedRepo.repoUrl,
      apiBaseUrl: String(config.updateSource?.apiBaseUrl || parsedRepo.apiBaseUrl).trim()
    }
  }
}

export function writeGeneratedVariant(projectRoot, variant) {
  const { generatedVariantPath } = getVariantPaths(projectRoot)
  fs.writeFileSync(generatedVariantPath, `${JSON.stringify(variant, null, 2)}\n`, 'utf-8')
}

export function removeGeneratedVariant(projectRoot) {
  const { generatedVariantPath } = getVariantPaths(projectRoot)
  if (fs.existsSync(generatedVariantPath)) fs.rmSync(generatedVariantPath)
}

export function prepareVariant(projectRoot, { spec = false } = {}) {
  if (!spec) {
    removeGeneratedVariant(projectRoot)
    return { variant: 'public' }
  }
  const variant = readSpecConfig(projectRoot)
  writeGeneratedVariant(projectRoot, variant)
  return variant
}
