import logger from '../lib/logger.js'

export function createNavigation({
  pages,
  navItems,
  mainPage,
  secondaryPage,
  openSecondaryButton,
  backButton,
  defaultSecondaryPage = 'settingsPage',
  settingsPage,
  hasUnsavedChanges = () => false,
  confirmDiscardChanges = async () => true,
  onSettingsPageSelected = () => {},
  onStatsPageSelected = () => {},
  onDiagnosticsPageShown = () => {}
}) {
  function playPageEnter(page) {
    if (!page) return
    page.classList.remove('motion-page-enter')
    void page.offsetWidth
    page.classList.add('motion-page-enter')
  }

  async function showPage(pageId) {
    if (settingsPage && settingsPage.classList.contains('active') && hasUnsavedChanges() && pageId !== 'settingsPage') {
      const shouldProceed = await confirmDiscardChanges()
      if (!shouldProceed) {
        logger.info('Page switch cancelled due to unsaved settings changes')
        return false
      }
    }

    Object.values(pages).forEach(page => {
      if (!page) return
      page.classList.toggle('active', page.id === pageId)
    })
    playPageEnter(pages[pageId])

    Object.entries(navItems).forEach(([page, nav]) => {
      if (!nav) return
      nav.classList.toggle('active', page === pageId)
    })

    if (pageId === 'diagnosticsPage') onDiagnosticsPageShown()
    if (pageId === 'statsPage') onStatsPageSelected()
    logger.info(`Page switched to: ${pageId}`)
    return true
  }

  async function showSecondaryPage(pageId = defaultSecondaryPage) {
    if (pageId === 'settingsPage') onSettingsPageSelected()
    const switched = await showPage(pageId)
    if (!switched) return false
    if (mainPage) mainPage.classList.remove('active')
    if (secondaryPage) {
      secondaryPage.classList.add('active')
      playPageEnter(secondaryPage)
    }
    return true
  }

  async function showMainPage() {
    if (settingsPage && settingsPage.classList.contains('active') && hasUnsavedChanges()) {
      const shouldProceed = await confirmDiscardChanges()
      if (!shouldProceed) {
        logger.info('Return to main page cancelled due to unsaved settings changes')
        return false
      }
    }
    if (secondaryPage) secondaryPage.classList.remove('active')
    if (mainPage) {
      mainPage.classList.add('active')
      playPageEnter(mainPage)
    }
    logger.info('Page switched to: mainPage')
    return true
  }

  function attachNavEvents() {
    if (navItems.settingsPage) {
      navItems.settingsPage.addEventListener('click', () => {
        onSettingsPageSelected()
        showPage('settingsPage')
      })
    }
    if (navItems.diagnosticsPage) {
      navItems.diagnosticsPage.addEventListener('click', () => {
        showPage('diagnosticsPage')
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

  function attachRootEvents() {
    openSecondaryButton?.addEventListener('click', () => {
      return showSecondaryPage(defaultSecondaryPage)
    })
    backButton?.addEventListener('click', () => {
      return showMainPage()
    })
  }

  return {
    showPage,
    showSecondaryPage,
    showMainPage,
    attachRootEvents,
    attachNavEvents
  }
}
