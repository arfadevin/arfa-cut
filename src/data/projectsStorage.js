const STORAGE_KEY = 'arfa-cut-recent-projects'

export function loadRecentProjects() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveRecentProject({ id, name, code, ratio = '16:9', fps = 30 }) {
  const projects = loadRecentProjects()
  const cleanName = (name || 'Untitled cut').trim() || 'Untitled cut'
  const entryId = id || `proj-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  const nextEntry = {
    id: entryId,
    name: cleanName,
    code,
    ratio,
    fps,
    updatedAt: Date.now(),
  }
  const filtered = projects.filter((p) => p.id !== entryId && p.name !== cleanName)
  const updated = [nextEntry, ...filtered].slice(0, 20)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
  } catch {
    // Ignore storage quota errors.
  }
  return updated
}

export function deleteRecentProject(id) {
  const projects = loadRecentProjects()
  const updated = projects.filter((p) => p.id !== id)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
  } catch {
    // Ignore storage quota errors.
  }
  return updated
}

export function renameRecentProject(id, nextName) {
  const cleanName = (nextName || '').trim()
  if (!cleanName) return loadRecentProjects()
  const projects = loadRecentProjects()
  const updated = projects.map((p) =>
    p.id === id ? { ...p, name: cleanName, updatedAt: Date.now() } : p,
  )
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
  } catch {
    // Ignore storage quota errors.
  }
  return updated
}
