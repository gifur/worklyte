import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import { prepareVariant } from './variant-config.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..')

function runElectronBuilder({ variant, publish }) {
  const builderCli = path.join(projectRoot, 'node_modules', 'electron-builder', 'cli.js')
  if (!fs.existsSync(builderCli)) {
    throw new Error('Missing electron-builder CLI. Run npm install before building.')
  }

  const args = ['--win']
  const artifactName = variant?.variant === 'spec'
    ? 'Worklyte-${version}-spec-win32-${arch}.${ext}'
    : 'Worklyte-${version}-win32-${arch}.${ext}'
  args.push(`-c.artifactName=${artifactName}`)
  if (publish) args.push('--publish', 'always')
  if (variant?.variant === 'spec') args.push(`-c.extraMetadata.author=${variant.author}`)

  const child = spawn(process.execPath, [builderCli, ...args], {
    cwd: projectRoot,
    env: {
      ...process.env,
      WORKLYTE_VARIANT: variant?.variant || 'public'
    },
    stdio: 'inherit',
    shell: false
  })

  child.on('exit', code => {
    process.exit(code ?? 1)
  })
  child.on('error', err => {
    console.error(err.message || err)
    process.exit(1)
  })
}

const args = process.argv.slice(2)
const isSpec = args.includes('spec')
const publish = args.includes('--publish') || args.includes('publish')

try {
  const variant = prepareVariant(projectRoot, { spec: isSpec })
  runElectronBuilder({ variant, publish })
} catch (err) {
  console.error(err.message || err)
  process.exit(1)
}
