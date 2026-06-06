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
      settingsPage: element('settingsPage'),
      diagnosticsPage: element('diagnosticsPage'),
      statsPage: element('statsPage'),
      aboutPage: element('aboutPage')
    }
    const navItems = {
      settingsPage: element('navSettings'),
      diagnosticsPage: element('navDiagnostics'),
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
    expect(pages.statsPage.classList.contains('motion-page-enter')).toBe(true)
    expect(pages.settingsPage.classList.contains('active')).toBe(false)
    expect(navItems.statsPage.classList.contains('active')).toBe(true)
    expect(onStatsPageSelected).toHaveBeenCalledTimes(1)
  })

  it('refreshes diagnostics only when the diagnostics page is shown', async () => {
    const pages = {
      settingsPage: element('settingsPage'),
      diagnosticsPage: element('diagnosticsPage')
    }
    const navItems = {
      settingsPage: element('navSettings'),
      diagnosticsPage: element('navDiagnostics')
    }
    const onDiagnosticsPageShown = vi.fn()
    const navigation = createNavigation({
      pages,
      navItems,
      settingsPage: pages.settingsPage,
      onDiagnosticsPageShown
    })

    await navigation.showPage('settingsPage')
    await navigation.showPage('diagnosticsPage')

    expect(onDiagnosticsPageShown).toHaveBeenCalledTimes(1)
    expect(pages.diagnosticsPage.classList.contains('active')).toBe(true)
    expect(navItems.diagnosticsPage.classList.contains('active')).toBe(true)
  })

  it('blocks leaving dirty settings when the discard confirmation is rejected', async () => {
    const pages = {
      settingsPage: element('settingsPage'),
      diagnosticsPage: element('diagnosticsPage'),
      statsPage: element('statsPage')
    }
    pages.settingsPage.classList.add('active')
    const navItems = {
      settingsPage: element('navSettings'),
      diagnosticsPage: element('navDiagnostics'),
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
      settingsPage: element('settingsPage'),
      diagnosticsPage: element('diagnosticsPage'),
      statsPage: element('statsPage'),
      aboutPage: element('aboutPage')
    }
    const navItems = {
      settingsPage: element('navSettings'),
      diagnosticsPage: element('navDiagnostics'),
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
    navItems.diagnosticsPage.listeners.click()
    expect(pages.diagnosticsPage.classList.contains('active')).toBe(true)
  })

  it('opens secondary settings hub and returns to the main page', async () => {
    const mainPage = element('mainPage')
    const secondaryPage = element('secondaryPage')
    mainPage.classList.add('active')
    const openSecondaryButton = element('openSettingsHubBtn')
    const backButton = element('backToMainBtn')
    const pages = {
      settingsPage: element('settingsPage'),
      diagnosticsPage: element('diagnosticsPage'),
      statsPage: element('statsPage'),
      aboutPage: element('aboutPage')
    }
    const navItems = {
      settingsPage: element('navSettings'),
      diagnosticsPage: element('navDiagnostics'),
      statsPage: element('navStats'),
      aboutPage: element('navAbout')
    }
    const onSettingsPageSelected = vi.fn()
    const navigation = createNavigation({
      pages,
      navItems,
      mainPage,
      secondaryPage,
      openSecondaryButton,
      backButton,
      settingsPage: pages.settingsPage,
      onSettingsPageSelected
    })

    navigation.attachRootEvents()
    await openSecondaryButton.listeners.click()

    expect(mainPage.classList.contains('active')).toBe(false)
    expect(secondaryPage.classList.contains('active')).toBe(true)
    expect(secondaryPage.classList.contains('motion-page-enter')).toBe(true)
    expect(pages.settingsPage.classList.contains('active')).toBe(true)
    expect(pages.settingsPage.classList.contains('motion-page-enter')).toBe(true)
    expect(onSettingsPageSelected).toHaveBeenCalledTimes(1)

    await backButton.listeners.click()

    expect(mainPage.classList.contains('active')).toBe(true)
    expect(mainPage.classList.contains('motion-page-enter')).toBe(true)
    expect(secondaryPage.classList.contains('active')).toBe(false)
  })

  it('blocks returning to main when dirty settings are not discarded', async () => {
    const mainPage = element('mainPage')
    const secondaryPage = element('secondaryPage')
    secondaryPage.classList.add('active')
    const pages = {
      settingsPage: element('settingsPage')
    }
    pages.settingsPage.classList.add('active')
    const confirmDiscardChanges = vi.fn(async () => false)
    const navigation = createNavigation({
      pages,
      navItems: {},
      mainPage,
      secondaryPage,
      settingsPage: pages.settingsPage,
      hasUnsavedChanges: () => true,
      confirmDiscardChanges
    })

    const result = await navigation.showMainPage()

    expect(result).toBe(false)
    expect(confirmDiscardChanges).toHaveBeenCalledTimes(1)
    expect(secondaryPage.classList.contains('active')).toBe(true)
    expect(mainPage.classList.contains('active')).toBe(false)
  })
})
