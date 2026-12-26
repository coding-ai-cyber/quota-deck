import { isAppVisible } from '../lib/appVisibility';
import type { AppKey, Settings, ViewKey } from '../types';

/** 统一工作台侧边栏菜单语义 */
export type UnifiedSection =
  | 'overview'
  | 'accounts'
  | 'checkin'
  | 'credits'
  | 'usage-records'
  | 'api-service'
  | 'settings'
  | 'logs';

/** 展示层独立拆分的平台 Tab（后端表不动：qoder-cn / qoder-global 共享 Qoder 后端） */
export type PlatformTabKey =
  | 'trae'
  | 'buddy'
  | 'qoder-cn'
  | 'qoder-global'
  | 'buddy-ai'
  | 'codearts';

export interface PlatformTabMeta {
  key: PlatformTabKey;
  label: string;
  appKey: AppKey;
  endpoint: string;
  color: string;
  region?: 'cn' | 'global';
}

export const PLATFORM_TABS: PlatformTabMeta[] = [
  { key: 'trae', label: 'Trae', appKey: 'trae', endpoint: '内置池', color: '#6366f1' },
  { key: 'buddy', label: 'Buddy 国内', appKey: 'buddy', endpoint: 'WorkBuddy CN', color: '#10b981' },
  { key: 'buddy-ai', label: 'Buddy 国际', appKey: 'buddy-ai', endpoint: 'workbuddy.ai', color: '#f59e0b' },
  { key: 'qoder-cn', label: 'Qoder 国内', appKey: 'qoder', endpoint: 'qoder.com.cn', color: '#0ea5e9', region: 'cn' },
  { key: 'qoder-global', label: 'Qoder 国际', appKey: 'qoder', endpoint: 'qoder.com / *.qoder.sh', color: '#8b5cf6', region: 'global' },
  { key: 'codearts', label: 'CodeArts', appKey: 'codearts', endpoint: '华为云码道', color: '#ec4899' },
];

export function getVisiblePlatformTabs(settings: Settings | null): PlatformTabMeta[] {
  return PLATFORM_TABS.filter((t) => isAppVisible(settings, t.appKey));
}

export function sectionToViewKey(section: UnifiedSection, platform: PlatformTabKey): ViewKey {
  if (section === 'overview') return 'unified-overview';
  if (section === 'usage-records') return 'usage-records';
  if (section === 'logs') return 'logs';
  if (platform === 'trae') {
    if (section === 'accounts') return 'accounts';
    if (section === 'checkin') return 'checkin';
    if (section === 'credits') return 'credits';
    if (section === 'api-service') return 'api-service';
    return 'settings';
  }
  if (platform === 'buddy') {
    return `buddy-${section}` as ViewKey;
  }
  if (platform === 'qoder-cn' || platform === 'qoder-global') {
    return `qoder-${section}` as ViewKey;
  }
  if (platform === 'buddy-ai') {
    return `buddyai-${section}` as ViewKey;
  }
  return `codearts-${section}` as ViewKey;
}

export function viewKeyToSection(view: ViewKey): UnifiedSection {
  if (view === 'unified-overview' || view === 'dashboard') return 'overview';
  if (view === 'usage-records') return 'usage-records';
  if (view === 'logs') return 'logs';
  if (view.endsWith('accounts')) return 'accounts';
  if (view.endsWith('checkin')) return 'checkin';
  if (view.endsWith('credits')) return 'credits';
  if (view.endsWith('api-service')) return 'api-service';
  if (view.endsWith('settings')) return 'settings';
  return 'overview';
}

export function viewKeyToDefaultPlatform(view: ViewKey): PlatformTabKey | null {
  if (view.startsWith('buddyai-')) return 'buddy-ai';
  if (view.startsWith('buddy-')) return 'buddy';
  if (view.startsWith('qoder-')) return 'qoder-cn';
  if (view.startsWith('codearts-')) return 'codearts';
  if (view === 'accounts' || view === 'checkin' || view === 'credits' || view === 'api-service' || view === 'settings') {
    return 'trae';
  }
  return null;
}

export default function UnifiedPlatformTabs({
  platforms,
  active,
  onSelect,
}: {
  platforms: PlatformTabMeta[];
  active: PlatformTabKey;
  onSelect: (p: PlatformTabKey) => void;
}) {
  return (
    <div className="mb-5 overflow-x-auto pb-0.5">
      <div
        role="tablist"
        aria-label="平台切换"
        className="inline-flex min-w-max items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/75 p-1 shadow-sm backdrop-blur-sm dark:border-zinc-800/90 dark:bg-zinc-900/75"
      >
        {platforms.map((p) => {
          const isActive = p.key === active;
          return (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              title={`${p.label} · ${p.endpoint}`}
              onClick={() => onSelect(p.key)}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-medium transition-all duration-150 active:scale-[0.98] ${
                isActive
                  ? 'border border-slate-200/90 bg-white text-zinc-900 shadow-sm dark:border-zinc-700/90 dark:bg-zinc-800 dark:text-zinc-50'
                  : 'border border-transparent text-slate-500 hover:bg-slate-100/70 hover:text-slate-800 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full transition-shadow"
                style={{
                  backgroundColor: p.color,
                  boxShadow: isActive ? `0 0 0 3px ${p.color}28` : undefined,
                }}
              />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
