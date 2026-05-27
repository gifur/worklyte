import logger from '../lib/logger.js'

export function createNavigation({
  pages,
  navItems,
  settingsPage,
  hasUnsavedChanges = () => false,
  confirmDiscardChanges = async () => true,
  onSettingsPageSelected = () => {},
  onStatsPageSelected = () => {},
  onDiagnosticsPageShown = () => {}
}) {
  async function showPage(pageId) {
    if (settingsPage && settingsPage.classList.contains('active') && hasUnsavedChanges() && pageId !== 'settingsPage') {
      const shouldProceed = await confirmDiscardChanges()
      if (!shouldProceed) {
        logger.info('Page switch cancelled due to unsaved settings changes')
        return
      }
    }

    Object.values(pages).forEach(page => {
      if (!page) return
      page.classList.toggle('active', page.id === pageId)
    })

    Object.entries(navItems).forEach(([page, nav]) => {
      if (!nav) return
      nav.classList.toggle('active', page === pageId)
    })

    if (pageId === 'settingsPage') onDiagnosticsPageShown()
    if (pageId === 'statsPage') onStatsPageSelected()
    logger.info(`页面切换到：${pageId}`)
  }

  function attachNavEvents() {
    if (navItems.mainPage) {
      navItems.mainPage.addEventListener('click', () => {
        showPage('mainPage')
      })
    }
    if (navItems.settingsPage) {
      navItems.settingsPage.addEventListener('click', () => {
        onSettingsPageSelected()
        showPage('settingsPage')
      })
    }
    if (navItems.statsPage) {
      navItems.statsPage.addEventListener('click', () => {
        showPage('statsPage')
      })
    }
    if (navItems.aboutPage) {
      navItems.aboutPage.addEventListener('click', () => {
        showPage('aboutPage')
      })
    }
  }

  return {
    showPage,
    attachNavEvents
  }
}
