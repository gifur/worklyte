import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))

describe('package build configuration', () => {
  it('includes onboarding image assets used by the packaged app', () => {
    expect(packageJson.build.files).toContain('assets/tuorial_camrea_pos.jpg')
    expect(packageJson.build.files).toContain('assets/app-icons/icons8-private-64.png')
    expect(packageJson.build.files).toContain('assets/app-icons/icons8-symantec-64.png')
  })

  it('bundles the cmd updater zip extractor', () => {
    expect(packageJson.dependencies).toHaveProperty('7zip-bin')
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'node_modules/7zip-bin/win',
      to: 'updater/7zip/win'
    })
  })
})
