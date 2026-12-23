import { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  PlayCircle,
  Coins,
  Settings,
  Server,
  KeyRound,
  SlidersHorizontal,
  Palette,
  Info,
  Sparkles,
  Bot,
  Boxes,
  Globe,
  Code2,
} from 'lucide-react';
import { useAppStore } from '../store';
import { cn } from '../lib/cn';
import { nextTheme } from '../lib/themes';
import type { AppKey, ViewKey } from '../types';
import { viewKeyToSection, type UnifiedSection } from './UnifiedPlatformTabs';
import AboutDialog from './AboutDialog';
import SystemDialog from './SystemDialog';

export type { ViewKey };

/** 统一工作台固定 6 项菜单（去掉重复的 5 套应用侧栏与底部切换 Tab） */
const UNIFIED_NAV: { key: UnifiedSection; label: string; icon: typeof Users }[] = [
  { key: 'overview', label: '全局概览', icon: LayoutDashboard },
  { key: 'accounts', label: '账号管理', icon: Users },
  { key: 'checkin', label: '每日签到', icon: PlayCircle },
  { key: 'credits', label: '积分看板', icon: Coins },
  { key: 'api-service', label: '资源调度', icon: Server },
  { key: 'settings', label: '环境配置', icon: Settings },
];

/** 保留导出供 GeneralSettingsPanel 等旧引用兼容（系统设置「应用显示」仍复用） */
export const APP_TABS: { key: AppKey; label: string; icon: typeof Users; disabled?: boolean; title?: string }[] = [
  { key: 'trae', label: 'Trae', icon: Sparkles },
  { key: 'buddy', label: 'Buddy', icon: Bot, title: 'WorkBuddy / CodeBuddy' },
  { key: 'qoder', label: 'Qoder', icon: Boxes, title: 'Qoder（国内 / 国际）' },
  { key: 'codearts', label: 'CodeArts', icon: Code2, title: '华为云码道（国内站）' },
  { key: 'buddy-ai', label: 'BuddyAI', icon: Globe, title: 'Buddy 国际版（buddy-ai 独立池）' },
];
export const APP_KEYS = APP_TABS.map((t) => t.key);

export default function Sidebar({
  view,
  onSelectSection,
}: {
  view: ViewKey;
  onSelectSection: (section: UnifiedSection) => void;
}) {
  const pushToast = useAppStore((s) => s.pushToast);
  const setShowApiManager = useAppStore((s) => s.setShowApiManager);
  const [showAbout, setShowAbout] = useState(false);
  const [showSystem, setShowSystem] = useState(false);

  const activeSection = viewKeyToSection(view);

  const cycleTheme = async () => {
    const { settings, saveSettings } = useAppStore.getState();
    if (!settings) return;
    const next = nextTheme(settings.theme);
    try {
      await saveSettings({ theme: next.id });
      pushToast('success', `主题已切换：${next.name}`);
    } catch {
      /* toast 已发出 */
    }
  };

  return (
    <aside className="sticky left-0 z-10 flex h-full w-52 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="border-b border-slate-100 px-4 py-3.5 dark:border-zinc-800">
        <div className="truncate text-sm font-semibold">QuotaDeck</div>
        <div className="text-[11px] text-slate-400 dark:text-zinc-500">Unified AI Pool Dashboard</div>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {UNIFIED_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectSection(item.key)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition active:scale-[0.98]',
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800',
              )}
            >
              <Icon size={17} />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center justify-center gap-1 border-t border-slate-200 p-3 dark:border-zinc-800">
        <button
          onClick={() => setShowApiManager(true)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          aria-label="API 管理"
          title="API 管理（统一网关：启停 / 接口配置 / API Keys / 生态接入 / 用量统计）"
        >
          <KeyRound size={17} />
        </button>
        <button
          onClick={() => setShowSystem(true)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          aria-label="系统设置与系统日志查看"
          title="系统设置与系统日志查看"
        >
          <SlidersHorizontal size={17} />
        </button>
        <button
          onClick={() => void cycleTheme()}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          aria-label="切换主题"
          title="切换主题（在所有主题间轮询）"
        >
          <Palette size={17} />
        </button>
        <button
          onClick={() => setShowAbout(true)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          aria-label="软件说明"
          title="软件说明（版本 / 概述 / 作者 / 版权）"
        >
          <Info size={17} />
        </button>
      </div>
      <SystemDialog open={showSystem} onClose={() => setShowSystem(false)} />
      <AboutDialog open={showAbout} onClose={() => setShowAbout(false)} />
    </aside>
  );
}
