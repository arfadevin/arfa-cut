import { Mdi } from './Mdi'

const HERO_ACTIONS = [
  {
    id: 'editor',
    icon: 'chart-timeline-variant',
    title: 'EDITING',
    cardClass: 'bg-[#FACC15] text-[#1E0B36]',
    tileClass: 'bg-[#1E0B36] text-[#FACC15]',
  },
  {
    id: 'prompt',
    icon: 'console',
    title: 'PROMPT',
    cardClass: 'bg-[#FACC15] text-[#1E0B36]',
    tileClass: 'bg-[#1E0B36] text-[#FACC15]',
  },
  {
    id: 'projects',
    icon: 'folder-multiple-outline',
    title: 'RECENT PROJECT',
    cardClass: 'bg-[#FACC15] text-[#1E0B36]',
    tileClass: 'bg-[#1E0B36] text-[#FACC15]',
  },
]

export function HomeScreen({ appConfig, recentProjects = [], onNavigate }) {
  return (
    <main className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col overflow-y-auto px-6 pb-3 pt-5">
      <header className="flex items-center">
        <div className="min-w-0">
          <div className="text-[28px] font-extrabold leading-[32px] tracking-[-0.6px] text-white">
            {appConfig?.appName || 'Arfa Cut'}
          </div>
        </div>
      </header>

      {appConfig?.bannerEnabled && appConfig?.bannerText && (
        <div className="mt-4 rounded-2xl border border-[#FACC15]/40 bg-[#2A124C] px-4 py-3 text-[12.5px] font-semibold leading-5 text-[#FACC15]">
          {appConfig.bannerText}
        </div>
      )}

      <div className="mt-6 flex flex-col gap-4">
        {HERO_ACTIONS.map((action) => (
          <button
            key={action.id}
            type="button"
            onClick={() => onNavigate(action.id)}
            className={`flex h-[84px] w-full cursor-pointer items-center gap-4 rounded-2xl p-2 pr-4 text-left transition-transform active:scale-[0.99] ${action.cardClass}`}
          >
            <span
              className={`flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-xl ${action.tileClass}`}
            >
              <Mdi name={action.icon} size={30} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[22px] font-extrabold leading-[27px] tracking-[-0.4px]">
                {action.title}
              </span>
            </span>
            {action.id === 'projects' && (
              <span className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#1E0B36]/80">
                <span>{recentProjects.length}</span>
                <Mdi name="chevron-right" size={20} />
              </span>
            )}
          </button>
        ))}
      </div>
    </main>
  )
}
