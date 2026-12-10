import { useEffect, useState } from 'react'
import { AdminPanelScreen } from './components/AdminPanelScreen'
import { BuyScreen } from './components/BuyScreen'
import { ArfaBevelFilters } from './components/ArfaBevelFilters'
import { BottomNav } from './components/BottomNav'
import { EditorScreen } from './components/EditorScreen'
import { HomeScreen } from './components/HomeScreen'
import { LoginScreen } from './components/LoginScreen'
import { Mdi } from './components/Mdi'
import { ProfileScreen } from './components/ProfileScreen'
import { ProjectsScreen } from './components/ProjectsScreen'
import { PromptScreen } from './components/PromptScreen'
import { Sheet, SheetRow } from './components/Sheet'
import { SubscribeScreen } from './components/SubscribeScreen'
import { triggerTapFeedback } from './data/feedback'
import { getProductSession } from './data/productAccess'
import {
  checkUserAccess,
  DEFAULT_APP_CONFIG,
  incrementUserStat,
  subscribeAppConfig,
  subscribeUserDoc,
  syncUserProfile,
} from './data/adminBackend'
import {
  checkGoogleRedirectResult,
  formatAuthError,
  signOutUser,
  subscribeAuthState,
} from './data/firebase'
import {
  APP_VERSION,
  GUIDE_SECTIONS,
  SAMPLE_RECIPE,
  TUTORIAL_STEPS,
} from './data/mockData'
import {
  deleteRecentProject,
  loadRecentProjects,
  renameRecentProject,
  saveRecentProject,
} from './data/projectsStorage'

const SHEET_TITLES = {
  'get-app': 'Get the Arfa Cut app',
  account: 'Your account',
  'old-version': 'Use the old version',
  tutorial: 'Tutorial',
  guide: 'Guide',
  version: 'Version',
  support: 'Support Arfa Cut',
  'how-it-works': 'How it works',
  'about-transcript': 'About your transcript',
  renew: 'Renew your plan',
  'token-required': 'Access Token Required',
}

function AppSheetContent({ sheetId, user, onNavigate, onOpenSheet, onSignOut }) {
  switch (sheetId) {
    case 'get-app':
      return (
        <div className="flex flex-col gap-1">
          <p className="mb-2 text-[13.5px] leading-5 text-white/50">
            Arfa Cut also ships as a standalone app, so you can edit without the browser.
          </p>
          <SheetRow icon="android" title="Android" subtitle="APK · beta channel" />
          <SheetRow icon="apple" title="iOS" subtitle="TestFlight · invite only" />
          <SheetRow icon="web" title="Web app" subtitle="You are using it right now" />
        </div>
      )
    case 'account':
      return (
        <div className="flex flex-col gap-2">
          <div className="rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] p-4">
            <div className="text-[13px] text-white/40">Signed in as</div>
            <div className="mt-1 text-[15px] font-semibold">
              {user?.email || user?.displayName || 'Google Account'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onOpenSheet(null)
              onSignOut?.()
            }}
            className="mt-2 h-11 cursor-pointer rounded-full bg-white text-[14px] font-extrabold text-[#1E0B36] hover:bg-white/90"
          >
            Sign out
          </button>
        </div>
      )
    case 'old-version':
      return (
        <div className="flex flex-col gap-3">
          <p className="text-[13.5px] leading-5 text-white/50">
            The classic Arfa Cut editor is still online. Your earlier projects open there exactly as
            you left them - nothing is moved or converted.
          </p>
          <div className="rounded-2xl border border-[#FACC15]/30 bg-[#1E0B36] p-4 text-[13px] text-white/60">
            Old projects keep their own storage, so changes made in the old editor do not appear
            here automatically. Save the recipe as a .txt file and open it in Code to bring an edit
            across.
          </div>
          <button
            type="button"
            onClick={() => onOpenSheet(null)}
            className="h-11 cursor-pointer rounded-full bg-white text-[14px] font-extrabold text-[#1E0B36] hover:bg-white/90"
          >
            Continue
          </button>
        </div>
      )
    case 'tutorial':
      return (
        <div className="flex flex-col gap-1">
          {TUTORIAL_STEPS.map((step, index) => (
            <div key={step} className="flex items-start gap-3 py-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FACC15]/15 text-[12.5px] font-extrabold text-[#FACC15]">
                {index + 1}
              </span>
              <span className="text-[13.5px] leading-5 text-white/70">{step}</span>
            </div>
          ))}
          <button
            type="button"
            onClick={() => onNavigate('sample')}
            className="mt-2 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-white text-[14px] font-extrabold text-[#1E0B36] hover:bg-white/90"
          >
            <Mdi name="play" size={16} />
            Try it on the sample
          </button>
        </div>
      )
    case 'guide':
      return (
        <div className="flex flex-col gap-4">
          {GUIDE_SECTIONS.map((section) => (
            <div key={section.title}>
              <div className="text-[14px] font-bold text-white">{section.title}</div>
              <p className="mt-1 text-[13px] leading-5 text-white/50">{section.body}</p>
            </div>
          ))}
        </div>
      )
    case 'version':
      return (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between rounded-xl bg-[#1E0B36] px-4 py-3">
            <span className="text-[13.5px] text-white/60">Arfa Cut</span>
            <span className="text-[13.5px] font-semibold">{APP_VERSION}</span>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-[#1E0B36] px-4 py-3">
            <span className="text-[13.5px] text-white/60">Web build</span>
            <span className="text-[13.5px] font-semibold">arfa-cut</span>
          </div>
          <p className="mt-2 text-[12.5px] leading-5 text-white/40">
            This is a front-end clone built for learning. It is not affiliated with the original
            app.
          </p>
        </div>
      )
    case 'support':
      return (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3 rounded-2xl border border-[#FACC15]/40 bg-[#FACC15]/10 p-4">
            <Mdi name="heart-outline" size={24} className="text-[#FACC15]" />
            <p className="text-[13px] leading-5 text-white/70">
              Arfa Cut stays free while it is in beta. If it saves you time, you can help keep the
              updates coming.
            </p>
          </div>
          <SheetRow icon="coffee-outline" title="Buy a coffee" subtitle="One-time, any amount" />
          <SheetRow icon="repeat" title="Monthly support" subtitle="Cancel whenever you like" />
          <SheetRow icon="email-outline" title="Contact the team" subtitle="hello@arfacut.example" />
        </div>
      )
    case 'how-it-works':
      return (
        <div className="flex flex-col gap-3">
          <p className="text-[13.5px] leading-5 text-white/50">
            The Prompt screen turns words into an editable recipe:
          </p>
          <ol className="flex flex-col gap-2">
            {[
              'Paste or upload a transcript - timestamps are optional.',
              'Pick the ratio and frame rate, and turn facecam on if you recorded yourself.',
              'Tap Get the prompt: every line becomes a cut on the timeline.',
              'Paste the code in the editor to tweak it by hand.',
            ].map((step, index) => (
              <li key={step} className="flex gap-3 text-[13px] leading-5 text-white/70">
                <span className="font-extrabold text-[#FACC15]">{index + 1}.</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      )
    case 'about-transcript':
      return (
        <div className="flex flex-col gap-3 text-[13px] leading-5 text-white/60">
          <p>
            A transcript is just the spoken words of your video, one line per sentence. Timestamps
            like <span className="font-mono text-white/80">[00:07]</span> at the start of a line help
            Arfa Cut cut more precisely.
          </p>
          <p>
            You can paste text, upload a .txt or .srt file, or transcribe a recording right on this
            computer - the audio never has to leave the device.
          </p>
          <p className="text-white/40">Longer transcripts simply make longer timelines.</p>
        </div>
      )
    case 'renew':
      return (
        <div className="flex flex-col gap-3">
          <p className="text-[13.5px] leading-5 text-white/50">
            Your beta plan renews for another month at no cost. No card is on file, so nothing can be
            charged.
          </p>
          <button
            type="button"
            onClick={() => onOpenSheet(null)}
            className="h-11 cursor-pointer rounded-full bg-[#FACC15] text-[14px] font-extrabold text-[#1E0B36] hover:opacity-90"
          >
            Renew for another month
          </button>
        </div>
      )
    case 'token-required':
      return (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3 rounded-2xl border border-[#FACC15]/35 bg-[#1E0B36] p-4">
            <Mdi name="key-variant" size={22} className="mt-0.5 shrink-0 text-[#FACC15]" />
            <div className="text-[13.5px] leading-5 text-white/75">
              You can browse and view all screens in Arfa Cut, but an active{' '}
              <span className="font-bold text-[#FACC15]">Access Token</span> is required to edit,
              generate prompts, or export videos.
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onOpenSheet(null)
              onNavigate('subscribe')
            }}
            className="h-11 cursor-pointer rounded-full bg-[#FACC15] text-[14px] font-extrabold text-[#1E0B36] hover:opacity-90"
          >
            Enter Access Token
          </button>
        </div>
      )
    default:
      return null
  }
}

function pathToScreen(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/'
  if (clean === '/') return 'store'
  const appPath = clean.replace(/^\/arfacutapp/, '') || '/'
  if (appPath === '/') return 'home'
  if (appPath === '/adminpanelmeloginkro') return 'admin'
  if (appPath === '/login') return 'login'
  if (appPath === '/editor') return 'editor'
  if (appPath === '/prompt') return 'prompt'
  if (appPath === '/projects') return 'projects'
  if (appPath === '/subscription' || appPath === '/subscribtion') return 'subscribe'
  if (appPath === '/profile') return 'profile'
  return 'home'
}

function screenToPath(screen) {
  if (screen === 'store') return '/'
  if (screen === 'admin') return '/arfacutapp/adminpanelmeloginkro'
  if (screen === 'login') return '/arfacutapp/login'
  if (screen === 'editor') return '/arfacutapp/editor'
  if (screen === 'prompt') return '/arfacutapp/prompt'
  if (screen === 'projects') return '/arfacutapp/projects'
  if (screen === 'subscribe') return '/arfacutapp/subscription'
  if (screen === 'profile') return '/arfacutapp/profile'
  return '/arfacutapp'
}

export default function App() {
  const [screen, setScreen] = useState(() => pathToScreen(window.location.pathname))
  const [user, setUser] = useState(null)
  const [userDoc, setUserDoc] = useState(null)
  const [appConfig, setAppConfig] = useState(DEFAULT_APP_CONFIG)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  const [editorSeed, setEditorSeed] = useState(null)
  const [editorKey, setEditorKey] = useState(0)
  const [sheetId, setSheetId] = useState(null)
  const [recentProjects, setRecentProjects] = useState(() => loadRecentProjects())

  useEffect(() => {
    return subscribeAppConfig((cfg) => {
      setAppConfig(cfg)
    })
  }, [])

  useEffect(() => {
    if (!user?.uid) {
      setUserDoc(null)
      return () => {}
    }
    syncUserProfile(user)
    return subscribeUserDoc(user.uid, setUserDoc)
  }, [user])

  useEffect(() => {
    checkGoogleRedirectResult().catch((err) => {
      setAuthError(formatAuthError(err))
    })
    const unsubscribe = subscribeAuthState((firebaseUser) => {
      setUser(firebaseUser)
      setAuthReady(true)
      try {
        if (window.location.pathname === '/' || window.location.pathname === '/arfacutapp/adminpanelmeloginkro') return
        if (getProductSession()) return
        if (!firebaseUser && !window.location.pathname.endsWith('/login')) {
          window.history.replaceState(null, '', '/arfacutapp/login')
        } else if (firebaseUser && window.location.pathname.endsWith('/login')) {
          window.history.replaceState(null, '', '/arfacutapp')
          setScreen('home')
        }
      } catch {
        // Ignore history errors in restricted origins.
      }
    })
    return () => unsubscribe()
  }, [])

  useEffect(() => {
    const onPopState = () => {
      setScreen(pathToScreen(window.location.pathname))
    }
    const blockRefresh = (event) => {
      if (event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r')) {
        event.preventDefault()
      }
    }
    const onPointerDown = () => {
      triggerTapFeedback()
    }
    window.addEventListener('popstate', onPopState)
    window.addEventListener('keydown', blockRefresh)
    document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true })
    document.addEventListener('click', onPointerDown, { passive: true, capture: true })
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('keydown', blockRefresh)
      document.removeEventListener('pointerdown', onPointerDown, { capture: true })
      document.removeEventListener('click', onPointerDown, { capture: true })
    }
  }, [])

  const goTo = (nextScreen) => {
    const nextPath = screenToPath(nextScreen)
    try {
      if (window.location.pathname !== nextPath) {
        window.history.pushState(null, '', nextPath)
      }
    } catch {
      // Ignore history errors in restricted origins.
    }
    setScreen(nextScreen)
  }

  const handleOpenProject = (project) => {
    setEditorSeed({ code: project.code, ratio: project.ratio, fps: project.fps, projectId: project.id })
    setEditorKey((value) => value + 1)
    goTo('editor')
  }

  const handleDeleteProject = (id) => {
    setRecentProjects(deleteRecentProject(id))
  }

  const productSession = getProductSession()
  const accessStatus = productSession
    ? { allowed: true, reason: 'product', label: 'Arfa Cut Product', expiresAt: productSession.expiresAt }
    : checkUserAccess(userDoc, appConfig)

  const handleSaveProject = (projectData) => {
    if (!accessStatus.allowed) {
      setSheetId('token-required')
      return
    }
    setRecentProjects(saveRecentProject(projectData))
    if (user?.uid) {
      incrementUserStat(user.uid, 'projectsCount')
    }
  }

  const handleRenameProject = (id, nextName) => {
    setRecentProjects(renameRecentProject(id, nextName))
  }

  const handleClearProjects = () => {
    try {
      localStorage.removeItem('arfa-cut-recent-projects')
    } catch {
      // Ignore storage errors.
    }
    setRecentProjects([])
  }

  const handleSignOut = async () => {
    try {
      await signOutUser()
      setSheetId(null)
      goTo('login')
    } catch (err) {
      setAuthError(formatAuthError(err))
    }
  }

  const navigate = (route) => {
    if (route === 'editor') {
      goTo('editor')
    } else if (route === 'sample') {
      setEditorSeed(SAMPLE_RECIPE)
      setEditorKey((value) => value + 1)
      goTo('editor')
    } else if (route === 'prompt') {
      goTo('prompt')
    } else if (route === 'projects') {
      goTo('projects')
    } else if (route === 'subscribe') {
      goTo('subscribe')
    } else if (route === 'profile') {
      goTo('profile')
    } else {
      goTo('home')
    }
  }

  if (screen === 'store') {
    return <BuyScreen />
  }

  if (screen === 'admin') {
    return (
      <AdminPanelScreen
        user={user}
        appConfig={appConfig}
        onBackToApp={() => navigate(user ? 'home' : 'login')}
      />
    )
  }

  if (!authReady) {
    return (
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#1E0B36] text-white">
        <main className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col px-6 pb-3 pt-6">
          {/* Skeleton Header */}
          <div className="h-8 w-32 animate-pulse rounded-xl bg-[#2A124C]" />

          {/* Skeleton Hero Cards */}
          <div className="mt-7 flex flex-col gap-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex h-[84px] w-full animate-pulse items-center gap-4 rounded-2xl border border-[#FACC15]/15 bg-[#2A124C] p-2 pr-4"
              >
                <div className="h-[68px] w-[68px] shrink-0 rounded-xl bg-[#35185E]" />
                <div className="flex flex-1 flex-col gap-2">
                  <div className="h-5 w-36 rounded-lg bg-[#35185E]" />
                  <div className="h-3 w-24 rounded-md bg-[#35185E]/70" />
                </div>
              </div>
            ))}
          </div>
        </main>

        {/* Skeleton Bottom Nav */}
        <div className="mx-auto grid w-full max-w-[720px] grid-cols-3 gap-2.5 px-6 pb-5 pt-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[68px] animate-pulse rounded-2xl border border-[#FACC15]/15 bg-[#2A124C]"
            />
          ))}
        </div>
      </div>
    )
  }

  if (!user && !getProductSession()) {
    return <LoginScreen initialError={authError} />
  }

  const showBottomCards = screen === 'home' || screen === 'subscribe' || screen === 'profile'

  return (
    <>
      <ArfaBevelFilters />
      {showBottomCards && (
        <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#1E0B36] text-white">
          {screen === 'home' && (
            <HomeScreen
              appConfig={appConfig}
              recentProjects={recentProjects}
              onNavigate={navigate}
              onOpenProject={handleOpenProject}
              onDeleteProject={handleDeleteProject}
              onOpenSheet={setSheetId}
            />
          )}

          {screen === 'subscribe' && (
            <SubscribeScreen
              user={user}
              userDoc={userDoc}
              accessStatus={accessStatus}
              onBack={() => navigate('home')}
              onOpenSheet={setSheetId}
              onSignOut={handleSignOut}
            />
          )}

          {screen === 'profile' && (
            <ProfileScreen
              user={user}
              recentCount={recentProjects.length}
              onBack={() => navigate('home')}
              onClearProjects={handleClearProjects}
              onOpenSheet={setSheetId}
              onSignOut={handleSignOut}
            />
          )}

          <BottomNav current={screen} onNavigate={navigate} />
        </div>
      )}

      {screen === 'editor' && (
        <EditorScreen
          key={`editor-${editorKey}`}
          initialRecipe={editorSeed}
          canEdit={accessStatus.allowed}
          onRequireToken={() => setSheetId('token-required')}
          onExportSuccess={() => user?.uid && incrementUserStat(user.uid, 'exportsCount')}
          onBack={() => navigate('home')}
          onOpenSheet={setSheetId}
          onSaveProject={handleSaveProject}
        />
      )}

      {screen === 'prompt' && (
        <PromptScreen
          canEdit={accessStatus.allowed}
          onRequireToken={() => setSheetId('token-required')}
          onBack={() => navigate('home')}
          onOpenSheet={setSheetId}
          onSendToEditor={(recipe) => {
            setEditorSeed(recipe)
            setEditorKey((value) => value + 1)
            goTo('editor')
          }}
        />
      )}

      {screen === 'projects' && (
        <ProjectsScreen
          projects={recentProjects}
          onBack={() => navigate('home')}
          onOpenProject={handleOpenProject}
          onDeleteProject={handleDeleteProject}
          onRenameProject={handleRenameProject}
        />
      )}

      <Sheet
        open={Boolean(sheetId)}
        title={SHEET_TITLES[sheetId] || ''}
        onClose={() => setSheetId(null)}
      >
        <AppSheetContent
          sheetId={sheetId}
          user={user}
          onNavigate={navigate}
          onOpenSheet={setSheetId}
          onSignOut={handleSignOut}
        />
      </Sheet>
    </>
  )
}
