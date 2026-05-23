#!/usr/bin/env node
/**
 * Download face-api.js models (tfjs format) by fetching manifests and their shard files.
 * Usage: node download-faceapi-models.js [--out ./assets/models/face-api] [--source <baseUrl>]
 */
import fs from 'fs'
import path from 'path'
import https from 'https'
import http from 'http'

function mkdirpSync(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
}

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('http://') ? http : https
    lib.get(url, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(fetchUrl(res.headers.location))
      }
      if (res.statusCode !== 200) return reject(new Error(`Failed to fetch ${url}: ${res.statusCode}`))
      const chunks = []
      res.on('data', c => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks)))
    }).on('error', reject)
  })
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('http://') ? http : https
    lib.get(url, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(downloadFile(res.headers.location, dest))
      }
      if (res.statusCode !== 200) return reject(new Error(`Failed to download ${url}: ${res.statusCode}`))
      const file = fs.createWriteStream(dest)
      res.pipe(file)
      file.on('finish', () => file.close(resolve))
      file.on('error', err => reject(err))
    }).on('error', reject)
  })
}

async function main() {
  const args = process.argv.slice(2)
  const outIdx = args.indexOf('--out')
  const srcIdx = args.indexOf('--source')
  const outDir = outIdx >= 0 ? args[outIdx + 1] : path.join(process.cwd(), 'assets', 'models', 'face-api')
  const baseUrl = srcIdx >= 0 ? args[srcIdx + 1] : 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights'

  mkdirpSync(outDir)
  console.log('Downloading face-api models to', outDir)
  console.log('Source base URL:', baseUrl)

  const manifests = [
    'ssd_mobilenetv1_model-weights_manifest.json',
    'face_landmark_68_model-weights_manifest.json',
    'face_recognition_model-weights_manifest.json'
  ]

  for (const manifestName of manifests) {
    const manifestUrl = `${baseUrl}/${manifestName}`
    const destManifest = path.join(outDir, manifestName)
    try {
      console.log('Fetching manifest', manifestUrl)
      const buf = await fetchUrl(manifestUrl)
      fs.writeFileSync(destManifest, buf)
      console.log('Saved', destManifest)
      let manifest
      try { manifest = JSON.parse(buf.toString()) } catch (e) { manifest = null }
      if (manifest && Array.isArray(manifest)) {
        const files = new Set()
        manifest.forEach(entry => {
          if (Array.isArray(entry.paths)) entry.paths.forEach(p => files.add(p))
        })
        for (const f of files) {
          const url = `${baseUrl}/${f}`
          const dest = path.join(outDir, f)
          if (fs.existsSync(dest)) {
            console.log('Already exists, skipping', dest)
            continue
          }
          console.log('Downloading', url)
          try {
            await downloadFile(url, dest)
            console.log('Saved', dest)
          } catch (err) {
            console.warn('Failed to download shard', url, err.message)
          }
        }
      }
    } catch (err) {
      console.warn('Failed to fetch manifest', manifestUrl, err.message)
    }
  }

  console.log('Done. Please ensure assets/models/face-api is served by the app model server.')
}

main().catch(err => {
  console.error('Download script error:', err)
  process.exit(1)
})
