import { MoreHorizontal, Sunset, X, Bell, CalendarDays, FileText, FolderKanban, Home, ListChecks, Settings, Sparkles } from './FreehandIcons';
import { useState } from 'react';
import type { ActiveTab } from '../types/jobEntry';

interface MobileNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenQuickCapture: () => void;
  onOpenEndDay: () => void;
  followUpDueCount: number;
}

const PRIMARY_ITEMS: { id: ActiveTab; label: string; Icon: typeof Home }[] = [
  { id: 'my-day', label: 'My Day', Icon: Home },
  { id: 'calendar', label: 'Calendar', Icon: CalendarDays },
  { id: 'follow-ups', label: 'Follow-ups', Icon: Bell },
  { id: 'log', label: 'Log', Icon: ListChecks },
];

export function MobileNav({
  activeTab,
  onSelectTab,
  onOpenQuickCapture,
  onOpenEndDay,
  followUpDueCount,
}: MobileNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive =
    activeTab === 'projects' || activeTab === 'standup' || activeTab === 'preferences';

  const pickTab = (tab: ActiveTab) => {
    setMoreOpen(false);
    onSelectTab(tab);
  };

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-edge bg-surface backdrop-blur-sm md:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          {PRIMARY_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => pickTab(id)}
                className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emphasis ${
                  active ? 'text-emphasis' : 'text-secondary hover:text-label'
                }`}
              >
                <span className="relative">
                  <Icon
                    className="h-[19px] w-[19px] shrink-0"
                    aria-hidden="true"
                  />
                  {id === 'follow-ups' && followUpDueCount > 0 && (
                    <span className="absolute -top-1 -right-2 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-action px-1 font-mono text-[9px] font-semibold text-action-label tabular-nums">
                      {followUpDueCount > 9 ? '9+' : followUpDueCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium leading-none">{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
            className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emphasis ${
              moreActive || moreOpen ? 'text-emphasis' : 'text-secondary hover:text-label'
            }`}
          >
            <MoreHorizontal className="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-medium leading-none">More</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-ink/35 backdrop-blur-[1px] md:hidden"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More workspace options"
            className="w-full rounded-t-3xl bg-surface px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl"
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold text-label">More</h2>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMoreOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-secondary hover:bg-tint"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenQuickCapture();
                }}
                className="flex h-12 items-center gap-2.5 rounded-lg border border-edge px-3.5 text-sm font-medium text-label hover:bg-tint"
              >
                <Sparkles className="h-4 w-4 text-emphasis" aria-hidden="true" />
                Quick Capture
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenEndDay();
                }}
                className="flex h-12 items-center gap-2.5 rounded-lg border border-edge px-3.5 text-sm font-medium text-label hover:bg-tint"
              >
                <Sunset className="h-4 w-4 text-label notice" aria-hidden="true" />
                End Day
              </button>
              <button
                type="button"
                onClick={() => pickTab('projects')}
                className={`flex h-12 items-center gap-2.5 rounded-lg border px-3.5 text-sm font-medium ${
                  activeTab === 'projects'
                    ? 'border-emphasis bg-tint text-emphasis'
                    : 'border-edge text-label hover:bg-tint'
                }`}
              >
                <FolderKanban className="h-4 w-4" aria-hidden="true" />
                Projects
              </button>
              <button
                type="button"
                onClick={() => pickTab('standup')}
                className={`flex h-12 items-center gap-2.5 rounded-lg border px-3.5 text-sm font-medium ${
                  activeTab === 'standup'
                    ? 'border-emphasis bg-tint text-emphasis'
                    : 'border-edge text-label hover:bg-tint'
                }`}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Standup
              </button>
              <button
                type="button"
                onClick={() => pickTab('preferences')}
                className={`col-span-2 flex h-12 items-center gap-2.5 rounded-lg border px-3.5 text-sm font-medium ${
                  activeTab === 'preferences'
                    ? 'border-emphasis bg-tint text-emphasis'
                    : 'border-edge text-label hover:bg-tint'
                }`}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
