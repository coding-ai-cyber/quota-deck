import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  CalendarCheck2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { login, ApiError } from '../lib/tauri';
import { useAppStore } from '../store';
import { APP_NAME, APP_TAGLINE, APP_VERSION } from '../lib/about';
import { BrandMark } from '../components/BrandMark';
import { PLATFORM_TABS } from '../components/UnifiedPlatformTabs';

const HIGHLIGHTS = [
  { icon: Activity, title: '健康监控与智能容灾' },
  { icon: CalendarCheck2, title: '自动签到与配额看板' },
  { icon: ShieldCheck, title: '统一 OpenAI / Anthropic 网关' },
];

/**
 * 管理面登录页（ADR-4）：输入 admin token 换取 HttpOnly 会话 cookie。
 * token 来源：服务器 `conf/admin_token` 文件（首启自动生成）或 `AIWORK_ADMIN_TOKEN` 环境变量。
 */
export default function Login() {
  const afterLogin = useAppStore((s) => s.afterLogin);
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));

  const toggleThemePreview = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
    document.documentElement.dataset.theme = nextDark ? 'charcoal' : 'graphite';
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = token.trim();
    if (!t || busy) return;
    setBusy(true);
    setErr(null);
    try {
      await login(t);
      useAppStore.setState({ authed: true });
      await afterLogin();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-canvas relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8 sm:px-6">
      {/* 右上角明暗预览切换 */}
      <button
        type="button"
        onClick={toggleThemePreview}
        aria-label={isDark ? '切换为浅色主题' : '切换为深色主题'}
        title={isDark ? '切换为浅色预览' : '切换为深色预览'}
        className="fixed right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 shadow-sm backdrop-blur-sm transition hover:border-slate-300 hover:bg-white hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      >
        {isDark ? <Sun size={16} /> : <Moon size={16} />}
      </button>

      <div className="animate-pop-in relative z-10 grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white/95 shadow-soft-lg backdrop-blur-md lg:grid-cols-12 dark:border-zinc-800/90 dark:bg-zinc-900/80">
        {/* 左侧：品牌展示面板（桌面端显示） */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-zinc-950 p-9 text-zinc-100 lg:col-span-6 lg:flex dark:bg-zinc-950/90">
          <div className="login-grid pointer-events-none absolute inset-0" aria-hidden="true" />
          <div
            className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-sky-500/15 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative">
            <div className="flex items-center gap-3">
              <BrandMark size={38} iconSize={21} tone="light" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold tracking-tight text-white">{APP_NAME}</span>
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300 ring-1 ring-white/15">
                    v{APP_VERSION}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400">{APP_TAGLINE}</div>
              </div>
            </div>

            <h2 className="mt-8 text-2xl font-semibold leading-snug tracking-tight text-white">
              统一调度你的多平台
              <br />
              AI 账号池与网关配额
            </h2>

            <div className="mt-7 space-y-3">
              {HIGHLIGHTS.map(({ icon: Icon, title }) => (
                <div key={title} className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.08] text-zinc-200 ring-1 ring-white/[0.12]">
                    <Icon size={15} />
                  </span>
                  <span className="text-[13px] font-medium text-zinc-200">{title}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative mt-8 border-t border-white/10 pt-5">
            <div className="flex flex-wrap gap-1.5">
              {PLATFORM_TABS.map((p) => (
                <span
                  key={p.key}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-zinc-300 ring-1 ring-white/10"
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: p.color }} />
                  {p.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 右侧：登录表单 */}
        <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6">
          {/* 移动端品牌头 */}
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark size={40} iconSize={22} />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold text-slate-900 dark:text-zinc-100">{APP_NAME}</span>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
                  v{APP_VERSION}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">{APP_TAGLINE}</div>
            </div>
          </div>

          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
              登录控制台
            </h1>
          </div>

          <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-4">
            <div>
              <label htmlFor="aiwork-admin-token" className="label flex items-center gap-1.5">
                <KeyRound size={13} className="text-slate-400 dark:text-zinc-500" />
                管理令牌
              </label>
              <div className="relative">
                <input
                  id="aiwork-admin-token"
                  type={showToken ? 'text' : 'password'}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Admin Token"
                  autoFocus
                  autoComplete="current-password"
                  aria-invalid={Boolean(err)}
                  className="input h-11 pr-10 font-mono text-[13px]"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  aria-label={showToken ? '隐藏令牌' : '显示令牌'}
                >
                  {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {err && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200/90 bg-rose-50/90 px-3 py-2.5 text-xs leading-relaxed text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{err}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !token.trim()}
              className="btn-primary h-11 w-full text-sm font-medium"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />}
              {busy ? '登录中…' : '进入控制台'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
