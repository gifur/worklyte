import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const mainJs = readFileSync(resolve(process.cwd(), 'app/main.js'), 'utf8')

describe('main window configuration', () => {
  it('keeps the requested title bar background color', () => {
    expect(mainJs).toContain("backgroundColor: '#f6f1f7'")
  })
})
