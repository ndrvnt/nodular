const desktop = window.matchMedia('(min-width: 48.001rem)')

for (const menu of document.querySelectorAll('[data-nodular-menu]')) {
  if (menu.dataset.menuReady) continue
  const toggle = menu.querySelector('[data-menu-toggle]')
  const panel = menu.querySelector('[data-menu-panel]')
  if (!toggle || !panel) continue

  menu.dataset.menuReady = 'true'
  panel.id = `menu-${crypto.randomUUID()}`
  toggle.setAttribute('aria-controls', panel.id)
  const branches = [...menu.querySelectorAll('[data-submenu-toggle]')].map((button) => {
    const item = button.closest('.nodular-menu-item')
    const children = item.querySelector(':scope > [data-submenu-panel]')
    children.id = `submenu-${crypto.randomUUID()}`
    button.setAttribute('aria-controls', children.id)
    button.hidden = false
    return { button, item, children }
  })

  function closeBranch(branch) {
    branch.item.classList.remove('is-open', 'opens-left')
    branch.button.setAttribute('aria-expanded', 'false')
    for (const descendant of branches.filter((entry) => branch.children.contains(entry.item))) {
      descendant.item.classList.remove('is-open', 'opens-left')
      descendant.button.setAttribute('aria-expanded', 'false')
    }
  }

  function openBranch(branch) {
    for (const sibling of branches.filter(
      (entry) => entry.item.parentElement === branch.item.parentElement && entry !== branch,
    ))
      closeBranch(sibling)
    branch.item.classList.add('is-open')
    branch.button.setAttribute('aria-expanded', 'true')
    if (desktop.matches) {
      branch.item.classList.remove('opens-left')
      if (branch.children.getBoundingClientRect().right > window.innerWidth - 8)
        branch.item.classList.add('opens-left')
    }
  }

  function closeMenu() {
    menu.classList.remove('is-menu-open')
    toggle.setAttribute('aria-expanded', 'false')
    for (const branch of branches) closeBranch(branch)
  }

  toggle.addEventListener('click', () => {
    const open = !menu.classList.contains('is-menu-open')
    closeMenu()
    menu.classList.toggle('is-menu-open', open)
    toggle.setAttribute('aria-expanded', String(open))
  })

  for (const branch of branches) {
    branch.button.addEventListener('click', () => {
      if (branch.item.classList.contains('is-open')) closeBranch(branch)
      else openBranch(branch)
    })
    branch.button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown') return
      event.preventDefault()
      openBranch(branch)
      branch.children.querySelector('a')?.focus()
    })
    branch.item.addEventListener('pointerenter', (event) => {
      if (desktop.matches && event.pointerType !== 'touch') openBranch(branch)
    })
    branch.item.addEventListener('pointerleave', () => {
      if (desktop.matches && !branch.item.contains(document.activeElement)) closeBranch(branch)
    })
    branch.item.addEventListener('focusout', (event) => {
      if (!branch.item.contains(event.relatedTarget)) closeBranch(branch)
    })
  }

  menu.addEventListener('click', (event) => {
    if (!desktop.matches && event.target instanceof Element && event.target.closest('a'))
      closeMenu()
  })
  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    const branch = [...branches]
      .reverse()
      .find(
        (entry) => entry.item.classList.contains('is-open') && entry.item.contains(event.target),
      )
    if (branch) {
      event.preventDefault()
      closeBranch(branch)
      branch.button.focus()
    } else if (!desktop.matches && menu.classList.contains('is-menu-open')) {
      event.preventDefault()
      closeMenu()
      toggle.focus()
    }
  })
  menu.addEventListener('focusout', (event) => {
    if (!menu.contains(event.relatedTarget)) closeMenu()
  })
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target)) closeMenu()
  })
  desktop.addEventListener('change', () => {
    const focused = document.activeElement
    closeMenu()
    if (!desktop.matches && panel.contains(focused)) toggle.focus()
    if (desktop.matches && focused === toggle) panel.querySelector('a')?.focus()
  })
  toggle.hidden = false
  menu.classList.add('is-enhanced')
}
