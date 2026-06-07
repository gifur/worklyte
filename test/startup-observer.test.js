import { describe, expect, it } from 'vitest'
import { createStartupObserver } from '../src/lib/startup-observer.js'

function createElement(tagName) {
  return {
    tagName,
    className: '',
    textContent: '',
    children: [],
    appendChild(child) {
      this.children.push(child)
      return child
    },
    replaceChildren(...children) {
      this.children = children
    }
  }
}

function textOf(element) {
  return [
    element.textContent,
    ...(element.children || []).flatMap(child => textOf(child))
  ].filter(Boolean)
}

describe('startup observer', () => {
  it('records startup events and renders the timeline', () => {
    let perfMs = 0
    const detailsEl = createElement('div')
    const timelineEl = createElement('ol')
    const observer = createStartupObserver({
      doc: { createElement },
      performance: { now: () => perfMs },
      now: () => 1000 + perfMs,
      detailsEl,
      timelineEl
    })

    observer.recordStartupEvent('Renderer 脚本开始执行')
    perfMs = 25
    observer.recordStartupEvent('设置已读取', 'ok')

    expect(observer.clock.timeline).toHaveLength(2)
    expect(timelineEl.children).toHaveLength(2)
    expect(textOf(timelineEl.children[1])).toEqual(['+25ms', '设置已读取：ok'])
  })

  it('tracks step status and duration', () => {
    let perfMs = 10
    const detailsEl = createElement('div')
    const timelineEl = createElement('ol')
    const observer = createStartupObserver({
      doc: { createElement },
      performance: { now: () => perfMs },
      now: () => 1000 + perfMs,
      detailsEl,
      timelineEl
    })

    observer.startStartupStep('settings', '读取设置')
    perfMs = 60
    observer.endStartupStep('settings', 'ok')

    expect(observer.isStartupStepEnded('settings')).toBe(true)
    expect(textOf(detailsEl.children[0])).toContain('读取设置')
    expect(textOf(detailsEl.children[0]).join(' ')).toContain('耗时 50ms')
  })

  it('marks observed async failures as error and rethrows', async () => {
    const detailsEl = createElement('div')
    const timelineEl = createElement('ol')
    const observer = createStartupObserver({
      doc: { createElement },
      performance: { now: () => 0 },
      now: () => 1000,
      detailsEl,
      timelineEl
    })

    await expect(observer.observeStartupStep('load', '加载', async () => {
      throw new Error('boom')
    })).rejects.toThrow('boom')

    expect(observer.clock.steps.get('load').status).toBe('error')
    expect(textOf(detailsEl.children[0]).join(' ')).toContain('，error')
  })
})
