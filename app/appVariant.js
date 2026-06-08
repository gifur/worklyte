import fs from 'fs'
import path from 'path'

const PUBLIC_REPO_URL = 'https://gitee.com/gifur/worklyte'
const PUBLIC_API_BASE_URL = 'https://gitee.com/api/v5'
const LOCAL_VARIANT_FILE = 'variant.local.json'

function trimString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function stripGitSuffix(value) {
  return String(value || '').replace(/\.git$/i, '')
}

function parseRepoUrl(repoUrl) {
  const urlText = trimString(repoUrl)
  if (!urlText) return null

  try {
    const parsed = new URL(urlText)
    const segments = stripGitSuffix(parsed.pathname).split('/').filter(Boolean)
    const repo = segments.pop() || ''
    const owner = segments.pop() || ''
    if (!owner || !repo) return null
    return {
      owner,
      repo,
      repoUrl: stripGitSuffix(parsed.toString()),
      apiBaseUrl: `${parsed.origin}/api/v5`
    }
  } catch {
    return null
  }
}

function normalizeUpdateSource(source = {}, fallbackRepoUrl = PUBLIC_REPO_URL) {
  const parsed = parseRepoUrl(source.repoUrl || fallbackRepoUrl)
  return {
    owner: trimString(source.owner) || parsed?.owner || 'gifur',
    repo: trimString(source.repo) || parsed?.repo || 'worklyte',
    repoUrl: trimString(source.repoUrl) || parsed?.repoUrl || PUBLIC_REPO_URL,
    apiBaseUrl: trimString(source.apiBaseUrl) || parsed?.apiBaseUrl || PUBLIC_API_BASE_URL,
    token: process.env.WORKLYTE_GITEE_TOKEN || trimString(source.token)
  }
}

function readLocalVariant(appDir) {
  const filePath = path.join(appDir, LOCAL_VARIANT_FILE)
  if (!fs.existsSync(filePath)) return null
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'))
}

export function resolveAppVariantConfig({ appDir, packageJson }) {
  const localVariant = readLocalVariant(appDir)
  const isSpec = localVariant?.variant === 'spec' || process.env.WORKLYTE_VARIANT === 'spec'
  const variant = isSpec ? 'spec' : 'public'
  const updateSource = normalizeUpdateSource(localVariant?.updateSource, localVariant?.repoUrl)

  return {
    variant,
    author: trimString(localVariant?.author) || packageJson.author || '',
    showDonation: variant === 'spec' ? false : localVariant?.showDonation !== false,
    updateSupported: variant === 'spec' ? false : localVariant?.updateSupported !== false,
    offlineUpdateSupported: variant === 'spec',
    projectHomeUrl: trimString(localVariant?.homepageUrl) || updateSource.repoUrl || PUBLIC_REPO_URL,
    projectRepositoryUrl: updateSource.repoUrl || PUBLIC_REPO_URL,
    projectReleasesUrl: `${updateSource.repoUrl || PUBLIC_REPO_URL}/releases`,
    updateSource,
    updateAutoCheck: {
      mode: variant === 'spec' ? 'daily-at-hour' : 'daily-once',
      hour: 13,
      startupDelayMs: 20 * 1000,
      maxPerDay: 1
    }
  }
}
