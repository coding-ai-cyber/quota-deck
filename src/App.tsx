import { useEffect, useMemo, useState } from 'react';
import { Menu } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Toaster from './components/Toaster';
import UnifiedPlatformTabs, {
  getVisiblePlatformTabs,
  sectionToViewKey,
  viewKeyToDefaultPlatform,
  viewKeyToSection,
  type PlatformTabKey,
  type UnifiedSection,
} from './components/UnifiedPlatformTabs';
import { useAppStore } from './store';
import { resolveTheme } from './lib/themes';
import Login from './pages/Login';
import UnifiedOverview from './pages/UnifiedOverview';
import UsageRecords from './pages/UsageRecords';
import Accounts from './pages/Accounts';
import Checkin from './pages/Checkin';
import Logs from './pages/Logs';
import Settings from './pages/Settings';
import ApiService from './pages/ApiService';
import BuddyAccounts from './pages/buddy/BuddyAccounts';
import BuddyCheckin from './pages/buddy/BuddyCheckin';
import CreditsDashboard from './pages/dashboard/Dashboard';
import BuddyApiService from './pages/buddy/BuddyApiService';
import BuddySettings from './pages/buddy/BuddySettings';
import QoderAccounts from './pages/qoder/QoderAccounts';
import QoderCheckin from './pages/qoder/QoderCheckin';
import QoderApiService from './pages/qoder/QoderApiService';
import QoderSettings from './pages/qoder/QoderSettings';
import CodeArtsAccounts from './pages/codearts/CodeArtsAccounts';
import CodeArtsCheckin from './pages/codearts/CodeArtsCheckin';
import CodeArtsApiService from './pages/codearts/CodeArtsApiService';
import CodeArtsSettings from './pages/codearts/CodeArtsSettings';
import BuddyAiAccounts from './pages/buddyai/BuddyAiAccounts';
import BuddyAiCheckin from './pages/buddyai/BuddyAiCheckin';
import BuddyAiCredits from './pages/buddyai/BuddyAiCredits';
import BuddyAiApiService from './pages/buddyai/BuddyAiApiService';
import BuddyAiSettings from './pages/buddyai/BuddyAiSettings';
import ApiManagerModal from './components/api/ApiManagerModal';
import { BrandMark } from './components/BrandMark';

function renderSection(
  section: UnifiedSection,
  platform: PlatformTabKey,
  onJump: (sec: UnifiedSection, plat: PlatformTabKey) => void,
) {
  if (section === 'overview') return <UnifiedOverview onJump={onJump} />;
  if (section === 'usage-records') return <UsageRecords />;
  if (section === 'logs') return <Logs />;

  if (platform === 'trae') {
    if (section === 'accounts') return <Accounts />;
    if (section === 'checkin') return <Checkin />;
    if (section === 'credits') return <CreditsDashboard key="trae" platform="trae" />;
    if (section === 'api-service') return <ApiService />;
    return <Settings />;
  }
  if (platform === 'buddy') {
    if (section === 'accounts') return <BuddyAccounts />;
    if (section === 'checkin') return <BuddyCheckin />;
    if (section === 'credits') return <CreditsDashboard key="buddy" platform="buddy" />;
    if (section === 'api-service') return <BuddyApiService />;
    return <BuddySettings />;
  }
  if (platform === 'qoder-cn' || platform === 'qoder-global') {
    const region: 'cn' | 'global' = platform === 'qoder-global' ? 'global' : 'cn';
    if (section === 'accounts') return <QoderAccounts key={`qoder-accounts-${region}`} region={region} />;
    if (section === 'checkin') return <QoderCheckin key={`qoder-checkin-${region}`} region={region} />;
    if (section === 'credits') return <CreditsDashboard key={`qoder-credits-${region}`} platform="qoder" />;
    if (section === 'api-service') return <QoderApiService key={`qoder-api-${region}`} region={region} />;
    return <QoderSettings key={`qoder-settings-${region}`} region={region} />;
  }
  if (platform === 'buddy-ai') {
    if (section === 'accounts') return <BuddyAiAccounts />;
    if (section === 'checkin') return <BuddyAiCheckin />;
    if (section === 'credits') return <BuddyAiCredits />;
    if (section === 'api-service') return <BuddyAiApiService />;
    return <BuddyAiSettings />;
  }
  if (section === 'accounts') return <CodeArtsAccounts />;
  if (section === 'checkin') return <CodeArtsCheckin />;
  if (section === 'credits') return <CreditsDashboard key="codearts" platform="codearts" />;
  if (section === 'api-service') return <CodeArtsApiService key="codearts-api-service" />;
  return <CodeArtsSettings />;
}

export default function App() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const init = useAppStore((s) => s.init);
  const ready = useAppStore((s) => s.ready);
  const authed = useAppStore((s) => s.authed);
  const settings = useAppStore((s) => s.settings);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [platform, setPlatform] = useState<PlatformTabKey>('trae');

  const visiblePlatforms = useMemo(() => getVisiblePlatformTabs(settings), [settings]);
  const section = viewKeyToSection(view);

  // 旧组件内部调用 setView('qoder-accounts' / 'buddy-checkin' 等) 时同步页内平台 Tab
  useEffect(() => {
    const implied = viewKeyToDefaultPlatform(view);
    if (!implied) return;
    setPlatform((cur) => {
      if (implied === 'qoder-cn' && cur === 'qoder-global') return cur;
      return implied;
    });
  }, [view]);

  // 当前平台被隐藏时回落到第一个可见平台
  useEffect(() => {
    if (visiblePlatforms.length > 0 && !visiblePlatforms.some((p) => p.key === platform)) {
      setPlatform(visiblePlatforms[0].key);
    }
  }, [visiblePlatforms, platform]);

  const handleSelectSection = (nextSection: UnifiedSection) => {
    const targetPlatform = visiblePlatforms.some((p) => p.key === platform)
      ? platform
      : visiblePlatforms[0]?.key ?? 'trae';
    setView(sectionToViewKey(nextSection, targetPlatform));
  };

  const handleSelectPlatform = (nextPlatform: PlatformTabKey) => {
    setPlatform(nextPlatform);
    if (section !== 'overview' && section !== 'usage-records' && section !== 'logs') {
      setView(sectionToViewKey(section, nextPlatform));
    }
  };

  const handleJump = (nextSection: UnifiedSection, nextPlatform: PlatformTabKey) => {
    setPlatform(nextPlatform);
    setView(sectionToViewKey(nextSection, nextPlatform));
  };

  useEffect(() => {
    void init().catch((err) => {
      console.error('初始化失败:', err);
    });
  }, [init]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const theme = useAppStore.getState().settings?.theme;
      const t = resolveTheme(theme, mq.matches);
      document.documentElement.classList.toggle('dark', t.dark);
      document.documentElement.dataset.theme = t.id;
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings?.theme]);

  if (!ready) {
    return (
      <div className="app-canvas flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <BrandMark size={44} iconSize={24} />
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-zinc-400">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-zinc-800 dark:border-zinc-700 dark:border-t-zinc-200" />
            <span>正在加载 QuotaDeck…</span>
          </div>
        </div>
      </div>
    );
  }

  if (!authed) {
    return (
      <>
        <Login />
        <Toaster />
      </>
    );
  }

  const showPlatformTabs = section !== 'overview' && section !== 'usage-records' && section !== 'logs';
  const safePlatform = visiblePlatforms.some((p) => p.key === platform)
    ? platform
    : visiblePlatforms[0]?.key ?? 'trae';

  return (
    <div className="app-canvas flex h-full flex-col text-slate-800 dark:text-zinc-100">
      <div className="min-h-0 flex-1 overflow-x-auto">
        <div className="flex h-full min-w-[var(--app-min-width)]">
          <div className="hidden md:block">
            <Sidebar view={view} onSelectSection={handleSelectSection} />
          </div>
          <div className="fixed inset-x-0 top-0 z-30 flex h-12 items-center gap-2.5 border-b border-slate-200/80 bg-white/90 px-3 backdrop-blur-md md:hidden dark:border-zinc-800/90 dark:bg-zinc-950/90">
            <button
              type="button"
              aria-label="打开菜单"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <Menu size={20} />
            </button>
            <BrandMark size={24} iconSize={14} />
            <span className="text-sm font-semibold tracking-tight">QuotaDeck</span>
          </div>
          {drawerOpen && (
            <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
              <div className="absolute inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
              <div className="absolute inset-y-0 left-0 shadow-xl">
                <Sidebar
                  view={view}
                  onSelectSection={(sec) => {
                    handleSelectSection(sec);
                    setDrawerOpen(false);
                  }}
                />
              </div>
            </div>
          )}
          <main className="relative flex min-w-0 flex-1 flex-col">
            <div className="relative min-h-0 flex-1 overflow-auto p-5 pt-16 md:pt-5">
              {showPlatformTabs && (
                <UnifiedPlatformTabs
                  platforms={visiblePlatforms}
                  active={safePlatform}
                  onSelect={handleSelectPlatform}
                />
              )}
              {renderSection(section, safePlatform, handleJump)}
            </div>
          </main>
        </div>
      </div>
      <Toaster />
      <ApiManagerModal />
    </div>
  );
}
