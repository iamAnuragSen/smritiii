import { Plus, Bell, Moon, Settings, Sparkles, Sun } from './FreehandIcons';
import { useState } from 'react';
import type { ActiveTab } from '../types/jobEntry';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenNewEntry: () => void;
  onOpenQuickCapture: () => void;
  unreadNotificationsCount: number;
  onToggleNotifications: () => void;
  notificationsOpen: boolean;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'my-day', label: 'My Day' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'log', label: 'Daily Log' },
  { id: 'projects', label: 'Projects' },
  { id: 'follow-ups', label: 'Follow-ups' },
  { id: 'standup', label: 'Standup' },
];

export function Header({
  activeTab,
  onSelectTab,
  onOpenNewEntry,
  onOpenQuickCapture,
  unreadNotificationsCount,
  onToggleNotifications,
  notificationsOpen,
}: HeaderProps) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const themeLabel = dark ? 'Switch to light mode' : 'Switch to dark mode';
  function toggleTheme() {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    const favicon = document.querySelector<HTMLLinkElement>('#app-icon');
    if (favicon) favicon.href = '/smritiii-' + next + '.svg';
    setDark(!dark);
    try {
      localStorage.setItem('cadence_theme', next);
    } catch {
      // Keep the current tab usable when storage is disabled.
    }
  }

  return (
    <header className="app-bar sticky top-0 z-30 h-14 border-b border-edge bg-surface backdrop-blur-sm md:h-16">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-1 px-3 sm:gap-2 sm:px-3 lg:gap-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('my-day')}
          className="inline-flex items-center gap-2 shrink-0 whitespace-nowrap font-display text-xl font-bold tracking-tight text-label focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emphasis"
        >
          <img src={dark ? '/smritiii-dark.svg' : '/smritiii-light.svg'} alt="" className="size-9 shrink-0" />
          <span className="max-[359px]:sr-only">Smritiii</span>
        </button>

        {/* Zone 2: Primary navigation links (desktop) */}
        <nav aria-label="Primary" className="hidden min-w-0 items-center gap-2 overflow-x-auto [scrollbar-width:none] md:flex lg:gap-6">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`relative shrink-0 whitespace-nowrap h-16 text-xs lg:text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emphasis ${active ? 'text-emphasis' : 'text-secondary hover:text-label'
                  }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-[3px] rounded-t bg-emphasis"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Capture, Notifications, Preferences, Primary action */}
        <div className="flex shrink-0 items-center gap-0.5 lg:gap-2">
          <button
            type="button"
            onClick={onOpenQuickCapture}
            title="Quick Capture (Ctrl/Cmd+K)"
            aria-label="Quick Capture"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-edge bg-surface px-2.5 text-sm font-medium text-label transition-colors hover:bg-tint hover:text-label focus-visible:outline-2 focus-visible:outline-emphasis xl:px-3"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-emphasis" aria-hidden="true" />
            <span className="hidden xl:inline">Quick Capture</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={themeLabel}
            aria-label={themeLabel}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-label transition-colors hover:bg-tint hover:text-emphasis focus-visible:outline-2 focus-visible:outline-emphasis"
          >
            {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={onToggleNotifications}
            aria-expanded={notificationsOpen}
            aria-label={`Notifications (${unreadNotificationsCount})`}
            className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-emphasis ${notificationsOpen
              ? 'border-emphasis bg-tint text-emphasis'
              : 'border-transparent text-label hover:bg-tint hover:text-label'
              }`}
          >
            <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-action px-1 font-mono text-[10px] font-semibold text-action-label tabular-nums">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('preferences')}
            aria-label="Preferences"
            aria-current={activeTab === 'preferences' ? 'page' : undefined}
            className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-emphasis md:inline-flex ${activeTab === 'preferences'
              ? 'border-emphasis bg-tint text-emphasis'
              : 'border-transparent text-label hover:bg-tint hover:text-label'
              }`}
          >
            <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenNewEntry}
            aria-label="Log task"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-action px-3 text-sm font-medium text-action-label transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emphasis sm:px-3.5"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline md:hidden lg:inline">Log task</span>
            <span className="sm:hidden md:inline lg:hidden">Log</span>
          </button>
        </div>
      </div>
    </header>
  );
}
