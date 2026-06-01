import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const mainJs = readFileSync(resolve(process.cwd(), 'app/main.js'), 'utf8')

describe('main window configuration', () => {
  it('keeps the requested title bar background color', () => {
    expect(mainJs).toContain("backgroundColor: '#f6f1f7'")
  })

  it('starts centered at 60% available display width with a 4:3 aspect ratio', () => {
    expect(mainJs).toContain('const MAIN_WINDOW_WIDTH_RATIO = 0.6')
    expect(mainJs).toContain('const MAIN_WINDOW_ASPECT_RATIO = 4 / 3')
    expect(mainJs).toContain('const mainWindowBounds = getDefaultMainWindowBounds(screen.getPrimaryDisplay())')
    expect(mainJs).toContain('const width = Math.round(workArea.width * MAIN_WINDOW_WIDTH_RATIO)')
    expect(mainJs).toContain('const height = Math.round(width / MAIN_WINDOW_ASPECT_RATIO)')
    expect(mainJs).toContain('x: workArea.x + Math.round((workArea.width - width) / 2)')
    expect(mainJs).toContain('y: workArea.y + Math.round((workArea.height - height) / 2)')
    expect(mainJs).toContain('...mainWindowBounds')
  })
})
