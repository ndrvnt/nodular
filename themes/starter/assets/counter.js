document.addEventListener('click', (event) => {
  const button =
    event.target instanceof Element ? event.target.closest('[data-counter-increment]') : null
  if (!button) return
  const counter = button.closest('[data-nodular-counter]')
  const output = counter?.querySelector('[data-counter-value]')
  if (output) output.textContent = String(Number(output.textContent || 0) + 1)
})
