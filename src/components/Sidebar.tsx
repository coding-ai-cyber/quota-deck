import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  PlayCircle,
  Coins,
  History,
  Settings,
  Server,
  KeyRound,
  SlidersHorizontal,
  Palette,
  Info,
  ArrowUpCircle,
  Sparkles,
  Bot,
  Boxes,
  Globe,
  Code2,
} from 'lucide-react';
import { useAppStore } from '../store';
import { api } from '../lib/tauri';
import { cn } from '../lib/cn';
import { nextTheme } from '../lib/themes';
import type { AppKey, ViewKey } from '../types';
import { viewKeyToSection, type UnifiedSection } from './UnifiedPlatformTabs';
import AboutDialog, { type AppUpdateInfo } from './AboutDialog';
import SystemDialog from './SystemDialog';
import { BrandMark } from './BrandMark';

export type { ViewKey };

/** 统一工作台主导航菜单 */
const UNIFIED_NAV: { key: UnifiedSection; label: string; icon: typeof Users }[] = [
  { key: 'overview', label: '全局概览', icon: LayoutDashboard },
  { key: 'accounts', label: '账号管理', icon: Users },
  { key: 'checkin', label: '每日签到', icon: PlayCircle },
  { key: 'credits', label: '积分看板', icon: Coins },
  { key: 'usage-records', label: '使用记录', icon: History },
  { key: 'api-service', label: '资源调度', icon: Server },
  { key: 'settings', label: '环境配置', icon: Settings },
];

/** 保留导出供 GeneralSettingsPanel 等旧引用兼容（系统设置「应用显示」仍复用） */
export const APP_TABS: { key: AppKey; label: string; icon: typeof Users; disabled?: boolean; title?: string }[] = [
  { key: 'trae', label: 'Trae', icon: Sparkles },
  { key: 'buddy', label: 'Buddy', icon: Bot, title: 'WorkBuddy / CodeBuddy' },
  { key: 'buddy-ai', label: 'BuddyAI', icon: Globe, title: 'Buddy 国际版（buddy-ai 独立池）' },
  { key: 'qoder', label: 'Qoder', icon: Boxes, title: 'Qoder（国内 / 国际）' },
  { key: 'codearts', label: 'CodeArts', icon: Code2, title: '华为云码道（国内站）' },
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
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);

  useEffect(() => {
    let alive = true;
    void api.misc
      .checkUpdate(false)
      .then((info) => {
        if (alive) setUpdateInfo(info);
      })
      .catch(() => {
        /* 离线/受限网络静默降级 */
      });
    return () => {
      alive = false;
    };
  }, []);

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
    <aside className="sticky left-0 z-10 flex h-full w-56 shrink-0 flex-col border-r border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-zinc-800/90 dark:bg-zinc-950/85">
      <div className="flex items-center gap-2.5 border-b border-slate-100/90 px-4 py-4 dark:border-zinc-800/80">
        <BrandMark size={30} iconSize={17} />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
            QuotaDeck
          </div>
          <div className="truncate text-[10.5px] text-slate-400 dark:text-zinc-500">
            Unified AI Pool Dashboard
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-3.5">
        <div className="mb-2 px-2.5 text-[10.5px] font-medium tracking-wider text-slate-400 dark:text-zinc-500">
          控制台
        </div>
        {UNIFIED_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectSection(item.key)}
              className={cn(
                'group relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-all duration-150 active:scale-[0.98]',
                active
                  ? 'bg-brand-500/10 text-brand-700 ring-1 ring-inset ring-brand-500/20 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-400/25'
                  : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100',
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-brand-500 dark:bg-brand-400"
                />
              )}
              <Icon
                size={16}
                className={cn(
                  'shrink-0 transition-colors',
                  active ? 'text-brand-600 dark:text-brand-300' : 'text-slate-400 group-hover:text-slate-700 dark:text-zinc-500 dark:group-hover:text-zinc-200',
                )}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200/80 p-3 dark:border-zinc-800/80">
        {updateInfo?.has_update && updateInfo.latest_version && (
          <button
            type="button"
            onClick={() => setShowAbout(true)}
            className="mb-2 flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-200/90 bg-emerald-50/90 px-2.5 py-2 text-left text-xs font-medium text-emerald-700 transition hover:bg-emerald-100/80 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <ArrowUpCircle size={14} className="shrink-0" />
              <span className="truncate">发现新版本 v{updateInfo.latest_version}</span>
            </span>
            <span className="shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-emerald-500">
              升级
            </span>
          </button>
        )}
        <div className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/70 p-1 dark:border-zinc-800/80 dark:bg-zinc-900/60">
          <button
            onClick={() => setShowApiManager(true)}
            className="flex h-8 flex-1 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-slate-800 hover:shadow-sm active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="API 管理"
            title="API 管理（统一网关：启停 / 接口配置 / API Keys / 生态接入 / 用量统计）"
          >
            <KeyRound size={15} />
          </button>
          <button
            onClick={() => setShowSystem(true)}
            className="flex h-8 flex-1 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-slate-800 hover:shadow-sm active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="系统设置与系统日志查看"
            title="系统设置与系统日志查看"
          >
            <SlidersHorizontal size={15} />
          </button>
          <button
            onClick={() => void cycleTheme()}
            className="flex h-8 flex-1 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-slate-800 hover:shadow-sm active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="切换主题"
            title="切换主题（在所有主题间轮询）"
          >
            <Palette size={15} />
          </button>
          <button
            onClick={() => setShowAbout(true)}
            className="relative flex h-8 flex-1 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-slate-800 hover:shadow-sm active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="软件说明"
            title={
              updateInfo?.has_update && updateInfo.latest_version
                ? `发现新版本 v${updateInfo.latest_version}（点击查看升级指引）`
                : '软件说明（版本 / 更新检查 / 概述 / 版权）'
            }
          >
            <Info size={15} />
            {updateInfo?.has_update && (
              <span
                aria-hidden="true"
                className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-900"
              />
            )}
          </button>
        </div>
      </div>
      <SystemDialog open={showSystem} onClose={() => setShowSystem(false)} />
      <AboutDialog
        open={showAbout}
        onClose={() => setShowAbout(false)}
        updateInfo={updateInfo}
        onUpdateInfo={setUpdateInfo}
      />
    </aside>
  );
}
