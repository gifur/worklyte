import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))

describe('package build configuration', () => {
  it('includes onboarding image assets used by the packaged app', () => {
    expect(packageJson.build.files).toContain('assets/tuorial_camrea_pos.jpg')
  })
})
