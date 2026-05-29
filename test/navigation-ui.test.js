import { describe, expect, it, vi } from 'vitest'
import { createNavigation } from '../src/ui/navigation.js'

function createClassList() {
  const classes = new Set()
  return {
    add: name => classes.add(name),
    remove: name => classes.delete(name),
    contains: name => classes.has(name),
    toggle(name, enabled) {
      if (enabled) classes.add(name)
      else classes.delete(name)
    }
  }
}

function element(id) {
  return {
    id,
    listeners: {},
    classList: createClassList(),
    addEventListener(event, handler) {
      this.listeners[event] = handler
    }
  }
}

describe('navigation adapter', () => {
  it('switches active page and nav item without touching page business logic', async () => {
    const pages = {
      mainPage: element('mainPage'),
      settingsPage: element('settingsPage'),
      statsPage: element('statsPage'),
      aboutPage: element('aboutPage')
    }
    const navItems = {
      mainPage: element('navMain'),
      settingsPage: element('navSettings'),
      statsPage: element('navStats'),
      aboutPage: element('navAbout')
    }
    const onStatsPageSelected = vi.fn()
    const navigation = createNavigation({
      pages,
      navItems,
      settingsPage: pages.settingsPage,
      onStatsPageSelected
    })

    await navigation.showPage('statsPage')

    expect(pages.statsPage.classList.contains('active')).toBe(true)
    expect(pages.mainPage.classList.contains('active')).toBe(false)
    expect(navItems.statsPage.classList.contains('active')).toBe(true)
    expect(onStatsPageSelected).toHaveBeenCalledTimes(1)
  })

  it('blocks leaving dirty settings when the discard confirmation is rejected', async () => {
    const pages = {
      settingsPage: element('settingsPage'),
      statsPage: element('statsPage')
    }
    pages.settingsPage.classList.add('active')
    const navItems = {
      settingsPage: element('navSettings'),
      statsPage: element('navStats')
    }
    const confirmDiscardChanges = vi.fn(async () => false)
    const navigation = createNavigation({
      pages,
      navItems,
      settingsPage: pages.settingsPage,
      hasUnsavedChanges: () => true,
      confirmDiscardChanges
    })

    await navigation.showPage('statsPage')

    expect(confirmDiscardChanges).toHaveBeenCalledTimes(1)
    expect(pages.settingsPage.classList.contains('active')).toBe(true)
    expect(pages.statsPage.classList.contains('active')).toBe(false)
  })

  it('wires nav click handlers to page switching callbacks', () => {
    const pages = {
      mainPage: element('mainPage'),
      settingsPage: element('settingsPage'),
      statsPage: element('statsPage'),
      aboutPage: element('aboutPage')
    }
    const navItems = {
      mainPage: element('navMain'),
      settingsPage: element('navSettings'),
      statsPage: element('navStats'),
      aboutPage: element('navAbout')
    }
    const onSettingsPageSelected = vi.fn()
    const navigation = createNavigation({
      pages,
      navItems,
      settingsPage: pages.settingsPage,
      onSettingsPageSelected
    })

    navigation.attachNavEvents()
    navItems.settingsPage.listeners.click()

    expect(onSettingsPageSelected).toHaveBeenCalledTimes(1)
    expect(pages.settingsPage.classList.contains('active')).toBe(true)
  })
})
