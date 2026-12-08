import { useRef, useState } from 'react'
import { Mdi } from './Mdi'
import { Sheet, SheetRow } from './Sheet'

function formatUpdated(ts) {
  if (!ts) return 'Saved locally'
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return 'Saved locally'
  }
}

export function ProjectsScreen({
  projects = [],
  onBack,
  onOpenProject,
  onDeleteProject,
  onRenameProject,
}) {
  const [activeProject, setActiveProject] = useState(null)
  const [renamingProject, setRenamingProject] = useState(null)
  const [renameValue, setRenameValue] = useState('')
  const [toast, setToast] = useState('')
  const pressTimerRef = useRef(null)
  const longPressedRef = useRef(false)

  const flash = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }

  const startLongPress = (project) => {
    longPressedRef.current = false
    clearTimeout(pressTimerRef.current)
    pressTimerRef.current = setTimeout(() => {
      longPressedRef.current = true
      setActiveProject(project)
    }, 450)
  }

  const cancelLongPress = () => {
    clearTimeout(pressTimerRef.current)
  }

  const handleCardClick = (project) => {
    if (longPressedRef.current) {
      longPressedRef.current = false
      return
    }
    onOpenProject(project)
  }

  const exportJson = (project) => {
    const payload = {
      name: project.name,
      ratio: project.ratio || '16:9',
      fps: project.fps || 30,
      updatedAt: project.updatedAt,
      code: project.code,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const slug = (project.name || 'arfa-cut-project')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    link.href = url
    link.download = `${slug || 'arfa-cut-project'}.json`
    link.click()
    URL.revokeObjectURL(url)
    setActiveProject(null)
    flash(`Exported ${slug || 'project'}.json`)
  }

  const shareProject = async (project) => {
    const shareText = project.code || JSON.stringify(project, null, 2)
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${project.name} — Arfa Cut`,
          text: shareText,
        })
        setActiveProject(null)
        return
      }
    } catch {
      // Fall back to clipboard copy.
    }
    try {
      await navigator.clipboard.writeText(shareText)
      flash('Project copied to clipboard for sharing')
    } catch {
      flash('Could not share on this device')
    }
    setActiveProject(null)
  }

  const submitRename = () => {
    if (!renamingProject || !renameValue.trim()) return
    onRenameProject(renamingProject.id, renameValue.trim())
    setRenamingProject(null)
    flash('Project renamed')
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#1E0B36] text-white">
      <header className="mx-auto flex h-[56px] w-full max-w-[720px] shrink-0 items-center gap-3 border-b border-[#FACC15]/20 px-4">
        <button
          type="button"
          aria-label="Back"
          onClick={onBack}
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/40 bg-[#35185E] text-white transition-colors hover:bg-[#432075]"
        >
          <Mdi name="arrow-left" size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[18px] font-extrabold tracking-wide text-white">
            RECENT PROJECT
          </h1>
          <div className="text-[11.5px] text-[#FACC15]/80">
            {projects.length} {projects.length === 1 ? 'project' : 'projects'} · Long press for options
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[720px] flex-1 overflow-y-auto px-4 pb-10 pt-4">
        {projects.length === 0 ? (
          <div className="mt-14 flex flex-col items-center text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#FACC15]/30 bg-[#2A124C] text-[#FACC15]">
              <Mdi name="folder-open-outline" size={32} />
            </div>
            <div className="mt-4 text-[17px] font-bold text-white">No saved projects yet</div>
            <p className="mt-1 max-w-[260px] text-[13px] text-white/55">
              Create or edit a project in EDITING and it will automatically appear here.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {projects.map((project) => (
              <div
                key={project.id}
                role="button"
                tabIndex={0}
                onPointerDown={() => startLongPress(project)}
                onPointerUp={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onPointerMove={cancelLongPress}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setActiveProject(project)
                }}
                onClick={() => handleCardClick(project)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onOpenProject(project)
                  }
                }}
                className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#FACC15]/25 bg-[#2A124C] p-3.5 transition-colors hover:bg-[#35185E]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#1E0B36] text-[#FACC15]">
                  <Mdi name="movie-open" size={24} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-extrabold text-white">
                    {project.name}
                  </div>
                  <div className="mt-0.5 text-[12px] text-white/55">
                    {project.ratio || '16:9'} · {project.fps || 30} fps · {formatUpdated(project.updatedAt)}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`More options for ${project.name}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    setActiveProject(project)
                  }}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#FACC15]/30 bg-[#1E0B36] text-[#FACC15] hover:bg-[#35185E]"
                >
                  <Mdi name="dots-vertical" size={19} />
                </button>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Long-press / options popup */}
      <Sheet
        open={Boolean(activeProject)}
        title={activeProject?.name || 'Project options'}
        onClose={() => setActiveProject(null)}
      >
        {activeProject && (
          <div className="flex flex-col gap-1">
            <SheetRow
              icon="eye-outline"
              title="Open in Editor"
              subtitle="Continue editing this project"
              onClick={() => {
                const proj = activeProject
                setActiveProject(null)
                onOpenProject(proj)
              }}
            />
            <SheetRow
              icon="pencil-outline"
              title="Rename"
              subtitle="Change project name"
              onClick={() => {
                setRenamingProject(activeProject)
                setRenameValue(activeProject.name)
                setActiveProject(null)
              }}
            />
            <SheetRow
              icon="share-variant-outline"
              title="Share"
              subtitle="Share or copy project code"
              onClick={() => shareProject(activeProject)}
            />
            <SheetRow
              icon="code-json"
              title="Export .json"
              subtitle="Download project file as .json"
              onClick={() => exportJson(activeProject)}
            />
            <SheetRow
              icon="trash-can-outline"
              title="Delete"
              subtitle="Remove from this device"
              onClick={() => {
                onDeleteProject(activeProject.id)
                setActiveProject(null)
                flash('Project deleted')
              }}
            />
          </div>
        )}
      </Sheet>

      {/* Rename popup */}
      <Sheet
        open={Boolean(renamingProject)}
        title="Rename project"
        onClose={() => setRenamingProject(null)}
      >
        <div className="flex flex-col gap-3">
          <input
            type="text"
            autoFocus
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitRename()
            }}
            placeholder="Project name"
            className="h-12 w-full rounded-xl border border-[#FACC15]/40 bg-[#1E0B36] px-4 text-[15px] font-semibold text-white outline-none"
          />
          <button
            type="button"
            onClick={submitRename}
            className="h-11 cursor-pointer rounded-full bg-[#FACC15] text-[14.5px] font-extrabold text-[#1E0B36] hover:opacity-90"
          >
            Save name
          </button>
        </div>
      </Sheet>

      {toast && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#FACC15]/35 bg-[#2A124C] px-4 py-2 text-[12.5px] font-semibold text-[#FACC15] shadow-lg">
          {toast}
        </div>
      )}
    </div>
  )
}
