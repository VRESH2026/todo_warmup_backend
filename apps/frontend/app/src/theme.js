const KEY = 'todo_theme'

export function getTheme() {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}

export function applyTheme(theme) {
  if (theme === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
}

export function setTheme(theme) {
  applyTheme(theme)
  try { localStorage.setItem(KEY, theme) } catch { /* retain the in-memory choice */ }
}
