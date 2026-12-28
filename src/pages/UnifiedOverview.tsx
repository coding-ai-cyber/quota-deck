import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Gauge,
  RefreshCw,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getVisiblePlatformTabs,
  type PlatformTabKey,
  type PlatformTabMeta,
  type UnifiedSection,
} from '../components/UnifiedPlatformTabs';
import { api } from '../lib/tauri';
import { useAppStore } from '../store';
import type {
  ApiLogEntry,
  ApiPoolFile,
  BuddyAiAccountView,
  CodeartsAccountView,
  PoolStatus,
  QoderAccountView,
  QoderCheckinRecord,
  UnifiedModel,
  WorkBuddyAccountView,
} from '../types';

interface PlatformStat {
  meta: PlatformTabMeta;
  total: number;
  healthy: number;
  alerts: number;
  checkedToday: number;
  credits: number;
  poolOn: boolean;
}

interface ProbeSlot {
  ok: boolean;
  ms: number;
  label: string;
}

const PROBE_STORAGE_KEY = 'quotadeck.health.model_probes.v3';

function loadStoredProbes(): Record<string, ProbeSlot[]> {
  try {
    const raw = localStorage.getItem(PROBE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ProbeSlot[]>) : {};
  } catch {
    return {};
  }
}

function saveStoredProbes(map: Record<string, ProbeSlot[]>) {
  try {
    localStorage.setItem(PROBE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage quota */
  }
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function lastNDays(n: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }
  return out;
}

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, s: number, e: number) {
  const a = polar(cx, cy, r, s);
  const b = polar(cx, cy, r, e);
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${Math.abs(e - s) > 180 ? 1 : 0} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

function fmtCompact(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
  return Math.round(n).toLocaleString('en-US');
}

function MiniSparkline({ values, color, id }: { values: number[]; color: string; id: string }) {
  const arr = values.length >= 2 ? values : [0, 0];
  const w = 96;
  const h = 32;
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = max - min || 1;
  const pts = arr.map((v, i) => [
    (i / (arr.length - 1)) * w,
    h - 4 - ((v - min) / span) * (h - 8),
  ]);
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${w},${h} L0,${h} Z`;
  const last = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-24 shrink-0 overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.6" fill={color} />
    </svg>
  );
}

function HealthGauge({
  score,
  healthyAcc,
  totalAcc,
  alerts,
  sweepTick,
  onSweep,
}: {
  score: number;
  healthyAcc: number;
  totalAcc: number;
  alerts: number;
  sweepTick: number;
  onSweep: () => void;
}) {
  const startDeg = -125;
  const endDeg = 125;
  const sweep = 250;
  const r = 88;
  const targetAngle = startDeg + sweep * (Math.max(0, Math.min(100, score)) / 100);
  const [angle, setAngle] = useState(startDeg);

  useEffect(() => {
    const t0 = window.setTimeout(() => setAngle(endDeg), 80);
    const t1 = window.setTimeout(() => setAngle(targetAngle), 760);
    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
    };
  }, [targetAngle, sweepTick, endDeg]);

  const zRed = arcPath(120, 118, r, startDeg, startDeg + sweep * 0.55);
  const zAmber = arcPath(120, 118, r, startDeg + sweep * 0.55 + 2.5, startDeg + sweep * 0.82 - 1.5);
  const zGreen = arcPath(120, 118, r, startDeg + sweep * 0.82 + 1.5, endDeg);

  const ticks = [];
  for (let i = 0; i <= 25; i++) {
    const frac = i / 25;
    const deg = startDeg + sweep * frac;
    const major = i % 5 === 0;
    const p1 = polar(120, 118, major ? 71 : 76, deg);
    const p2 = polar(120, 118, 80, deg);
    const color = frac < 0.55 ? '#f43f5e' : frac < 0.82 ? '#f59e0b' : '#10b981';
    ticks.push(
      <line
        key={`t-${i}`}
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke={major ? color : '#94a3b8'}
        strokeWidth={major ? 2.3 : 1.1}
        strokeLinecap="round"
        opacity={major ? 0.95 : 0.4}
      />,
    );
    if (major) {
      const lp = polar(120, 118, 56, deg);
      ticks.push(
        <text
          key={`l-${i}`}
          x={lp.x}
          y={lp.y + 4}
          textAnchor="middle"
          fontSize="12"
          className="fill-slate-400 dark:fill-zinc-500"
        >
          {Math.round(frac * 100)}
        </text>,
      );
    }
  }

  const statusText = totalAcc === 0 ? '待导号' : score >= 82 ? '状态优良' : score >= 55 ? '需留意' : '需处理';
  const statusColor = totalAcc === 0 ? '#94a3b8' : score >= 82 ? '#10b981' : score >= 55 ? '#f59e0b' : '#f43f5e';

  return (
    <div className="card flex h-full flex-col justify-between p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <Gauge size={15} className="text-sky-500" />
            <span>综合健康仪表</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-400 dark:text-zinc-500">凭证有效率 · 签到率 · 池可用度</p>
        </div>
        <button
          type="button"
          onClick={onSweep}
          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-500 transition hover:border-slate-400 hover:text-slate-800 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-500 dark:hover:text-zinc-200"
        >
          扫表
        </button>
      </div>

      <svg viewBox="0 0 240 202" className="mx-auto my-1 w-full max-w-[260px]">
        <path d={zRed} fill="none" stroke="#f43f5e" strokeWidth="10" strokeLinecap="round" opacity="0.82" />
        <path d={zAmber} fill="none" stroke="#f59e0b" strokeWidth="10" strokeLinecap="round" opacity="0.85" />
        <path d={zGreen} fill="none" stroke="#10b981" strokeWidth="10" strokeLinecap="round" opacity="0.92" />
        {ticks}
        <g
          style={{
            transform: `rotate(${angle.toFixed(1)}deg)`,
            transformOrigin: '120px 118px',
            transition: 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <polygon points="120,38 116.2,121 123.8,121" className="fill-zinc-900 dark:fill-zinc-100" />
          <polygon points="120,44 118.2,72 121.8,72" fill="#f43f5e" />
        </g>
        <circle cx="120" cy="118" r="10" className="fill-slate-100 stroke-slate-300 dark:fill-zinc-900 dark:stroke-zinc-700" strokeWidth="2" />
        <circle cx="120" cy="118" r="3.8" fill={statusColor} />
        <text
          x="120"
          y="160"
          textAnchor="middle"
          fontSize="30"
          fontWeight="700"
          className="fill-zinc-900 dark:fill-zinc-100"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {totalAcc === 0 ? '—' : score}
        </text>
        <text x="120" y="180" textAnchor="middle" fontSize="12" fontWeight="600" fill={statusColor}>
          {statusText}{totalAcc === 0 ? '' : ' · 满分 100'}
        </text>
      </svg>

      <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-xs dark:border-zinc-800">
        <div>
          <div className="text-slate-400 dark:text-zinc-500">健康账号</div>
          <div className="mt-0.5 font-semibold tabular-nums">{healthyAcc}/{totalAcc}</div>
        </div>
        <div>
          <div className="text-slate-400 dark:text-zinc-500">过期/重登</div>
          <div className={`mt-0.5 font-semibold tabular-nums ${alerts > 0 ? 'text-amber-500' : ''}`}>{alerts}</div>
        </div>
        <div>
          <div className="text-slate-400 dark:text-zinc-500">网关鉴权</div>
          <div className="mt-0.5 font-semibold text-emerald-500">已开启</div>
        </div>
      </div>
    </div>
  );
}

export default function UnifiedOverview({
  onJump,
}: {
  onJump: (section: UnifiedSection, platform: PlatformTabKey) => void;
}) {
  const settings = useAppStore((s) => s.settings);
  const traeAccounts = useAppStore((s) => s.accounts);
  const refreshTraeAccounts = useAppStore((s) => s.refreshAccounts);
  const pushToast = useAppStore((s) => s.pushToast);

  const visiblePlatforms = useMemo(() => getVisiblePlatformTabs(settings), [settings]);

  const [loading, setLoading] = useState(false);
  const [wbAccs, setWbAccs] = useState<WorkBuddyAccountView[]>([]);
  const [qdAccs, setQdAccs] = useState<QoderAccountView[]>([]);
  const [baAccs, setBaAccs] = useState<BuddyAiAccountView[]>([]);
  const [caAccs, setCaAccs] = useState<CodeartsAccountView[]>([]);
  const [pool, setPool] = useState<ApiPoolFile | null>(null);
  const [dailyOk, setDailyOk] = useState<Record<string, number>>({});
  const [dailyFail, setDailyFail] = useState<Record<string, number>>({});
  const [recentLogs, setRecentLogs] = useState<ApiLogEntry[]>([]);
  const [catalogModels, setCatalogModels] = useState<UnifiedModel[]>([]);
  const [probeModelByPool, setProbeModelByPool] = useState<Record<string, string>>({});
  const [manualProbes, setManualProbes] = useState<Record<string, ProbeSlot[]>>(() => loadStoredProbes());
  const [probingKey, setProbingKey] = useState<string | null>(null);
  const [sweepTick, setSweepTick] = useState(0);
  const [trendMode, setTrendMode] = useState<'ok' | 'fail'>('ok');
  const [trackerHover, setTrackerHover] = useState<string | null>(null);
  const [probeHover, setProbeHover] = useState<string | null>(null);
  const seqRef = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    try {
      await refreshTraeAccounts().catch(() => {});
      const [traeTrends, wb, qd, ba, ca, pf, wbRecs, qdRecs, baRecs, caRecs, logsRes, uModels] = await Promise.all([
        api.checkin.trends(30).catch(() => []),
        api.workbuddy.accountsList().catch(() => []),
        api.qoder.accountsList().catch(() => []),
        api.buddyai.accountsList().catch(() => []),
        api.codearts.accountsList().catch(() => []),
        api.apiServer.poolList().catch(() => null),
        api.workbuddy.checkinResults(30).catch(() => []),
        api.qoder.checkinResults(30).catch(() => []),
        api.buddyai.checkinResults(30).catch(() => []),
        api.codearts.checkinResults(30).catch(() => []),
        api.apiServer.logsRecent({ days: 7, pageSize: 200 }).catch(() => null),
        api.apiServer.unifiedModels(false).catch(() => []),
      ]);
      if (seq !== seqRef.current) return;
      setWbAccs(wb);
      setQdAccs(qd);
      setBaAccs(ba);
      setCaAccs(ca);
      setPool(pf);
      setRecentLogs(logsRes?.rows ?? []);
      setCatalogModels(uModels);

      const okMap: Record<string, number> = {};
      const failMap: Record<string, number> = {};
      const pushStatus = (date: string | undefined, status: string | undefined) => {
        if (!date || status === 'skip') return;
        const d = date.slice(0, 10);
        if (status === 'ok' || status === 'already' || status === 'success') {
          okMap[d] = (okMap[d] ?? 0) + 1;
        } else {
          failMap[d] = (failMap[d] ?? 0) + 1;
        }
      };
      for (const t of traeTrends) {
        if (!t.date) continue;
        const d = t.date.slice(0, 10);
        const okCount = (t.ok ?? 0) + (t.already ?? 0);
        const failCount = t.failed ?? 0;
        if (okCount > 0) okMap[d] = (okMap[d] ?? 0) + okCount;
        if (failCount > 0) failMap[d] = (failMap[d] ?? 0) + failCount;
      }
      for (const r of wbRecs as Array<{ date?: string; status?: string }>) {
        pushStatus(r.date, r.status);
      }
      for (const r of qdRecs as QoderCheckinRecord[]) {
        pushStatus(r.date, r.status);
      }
      for (const r of baRecs as Array<{ date?: string; status?: string }>) {
        pushStatus(r.date, r.status);
      }
      for (const r of caRecs as Array<{ date?: string; status?: string }>) {
        pushStatus(r.date, r.status);
      }
      setDailyOk(okMap);
      setDailyFail(failMap);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [refreshTraeAccounts]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const nowSec = Math.floor(Date.now() / 1000);
  const today = todayStr();

  const stats: PlatformStat[] = useMemo(() => {
    const qdCn = qdAccs.filter((a) => a.region !== 'global');
    const qdGl = qdAccs.filter((a) => a.region === 'global');

    const mapOne = (meta: PlatformTabMeta): PlatformStat => {
      if (meta.key === 'trae') {
        const total = traeAccounts.length;
        const alerts = traeAccounts.filter((a) => a.jwt_exp_hours != null && a.jwt_exp_hours <= 24).length;
        const checkedToday = traeAccounts.filter((a) => a.checked_today === true).length;
        const credits = traeAccounts.reduce((s, a) => s + (a.remaining_credits ?? a.credits ?? 0), 0);
        return { meta, total, healthy: Math.max(0, total - alerts), alerts, checkedToday, credits, poolOn: pool?.trae_enabled !== false };
      }
      if (meta.key === 'buddy') {
        const total = wbAccs.length;
        const alerts = wbAccs.filter((a) => a.needs_relogin || (a.access_token_expires_at != null && a.access_token_expires_at - nowSec <= 86400)).length;
        const credits = wbAccs.reduce((s, a) => s + (a.credits_balance ?? 0), 0);
        return { meta, total, healthy: Math.max(0, total - alerts), alerts, checkedToday: 0, credits, poolOn: pool?.wb_enabled === true };
      }
      if (meta.key === 'qoder-cn' || meta.key === 'qoder-global') {
        const list = meta.key === 'qoder-global' ? qdGl : qdCn;
        const total = list.length;
        const alerts = list.filter((a) => a.needs_relogin || (a.token_expires_at != null && a.token_expires_at - nowSec <= 86400)).length;
        const credits = list.reduce((s, a) => s + (a.credits_balance ?? 0), 0);
        const poolOn = meta.key === 'qoder-global' ? pool?.qoder_global_enabled === true : pool?.qoder_enabled === true;
        return { meta, total, healthy: Math.max(0, total - alerts), alerts, checkedToday: 0, credits, poolOn };
      }
      if (meta.key === 'buddy-ai') {
        const total = baAccs.length;
        const alerts = baAccs.filter((a) => a.needs_relogin || (a.access_token_expires_at != null && a.access_token_expires_at - nowSec <= 86400)).length;
        const credits = baAccs.reduce((s, a) => s + (a.credits_balance ?? 0), 0);
        return { meta, total, healthy: Math.max(0, total - alerts), alerts, checkedToday: 0, credits, poolOn: pool?.buddy_ai_enabled === true };
      }
      const total = caAccs.length;
      const alerts = caAccs.filter((a) => a.needs_relogin).length;
      const credits = caAccs.reduce((s, a) => s + (a.credits_balance ?? 0), 0);
      return { meta, total, healthy: Math.max(0, total - alerts), alerts, checkedToday: 0, credits, poolOn: pool?.codearts_enabled === true };
    };
    return visiblePlatforms.map(mapOne);
  }, [visiblePlatforms, traeAccounts, wbAccs, qdAccs, baAccs, caAccs, pool, nowSec]);

  const totalAcc = stats.reduce((s, x) => s + x.total, 0);
  const totalHealthy = stats.reduce((s, x) => s + x.healthy, 0);
  const totalAlerts = stats.reduce((s, x) => s + x.alerts, 0);
  const totalCredits = stats.reduce((s, x) => s + x.credits, 0);
  const poolOnCount = stats.filter((x) => x.poolOn).length;

  // 综合健康分（有真实账号时：70% 凭证健康率 + 30% 上游池就绪度）
  const healthScore = useMemo(() => {
    if (totalAcc === 0) return 0;
    const credRatio = totalHealthy / totalAcc;
    const poolRatio = stats.length ? poolOnCount / stats.length : 0;
    return Math.round(credRatio * 75 + poolRatio * 25);
  }, [totalAcc, totalHealthy, stats.length, poolOnCount]);

  // 近 30 天签到 Tracker
  const days30 = useMemo(() => lastNDays(30), []);
  const trackerStats = useMemo(() => {
    let okDays = 0;
    let warnDays = 0;
    let failDays = 0;
    const items = days30.map((d) => {
      const ok = dailyOk[d] ?? 0;
      const fail = dailyFail[d] ?? 0;
      let st: 'ok' | 'warn' | 'fail' | 'none' = 'none';
      if (ok > 0 && fail === 0) {
        st = 'ok';
        okDays++;
      } else if (ok > 0 && fail > 0) {
        st = 'warn';
        warnDays++;
      } else if (fail > 0) {
        st = 'fail';
        failDays++;
      }
      const tip = st === 'none' ? `${d}：无签到记录` : `${d}：成功 ${ok} 次 · 失败 ${fail} 次`;
      return { date: d, st, tip };
    });
    const active = okDays + warnDays + failDays;
    const rate = active ? `${Math.round(((okDays + warnDays * 0.5) / active) * 100)}%` : '—';
    return { items, okDays, warnDays, failDays, rate };
  }, [days30, dailyOk, dailyFail]);

  // 近 7 天趋势图数据
  const trendData = useMemo(() => {
    const days7 = lastNDays(7);
    return days7.map((d) => ({
      day: d.slice(5).replace('-', '/'),
      ok: dailyOk[d] ?? 0,
      fail: dailyFail[d] ?? 0,
    }));
  }, [dailyOk, dailyFail]);

  // 各平台可选模型清单（qoder-global 复用 qoder 目录）
  const modelsForPool = useCallback(
    (tabKey: PlatformTabKey): string[] => {
      const target = tabKey === 'qoder-cn' || tabKey === 'qoder-global' ? 'qoder' : tabKey;
      return catalogModels
        .filter((m) => m.sources.some((s) => s.pool === target && !s.disabled))
        .map((m) => m.id);
    },
    [catalogModels],
  );

  // 纯模型调用测活：锁定目标池发一条最小 /v1/chat/completions（max_tokens=1, stream=false）
  const runProbe = useCallback(async (tabKey: PlatformTabKey, silent = false) => {
    const stat = stats.find((s) => s.meta.key === tabKey);
    if (!stat || stat.total === 0) {
      if (!silent) {
        pushToast('info', `${stat?.meta.label ?? tabKey} 暂无账号，无法测试模型调用`);
      }
      return false;
    }
    const candidates = modelsForPool(tabKey);
    const chosen = probeModelByPool[tabKey] && candidates.includes(probeModelByPool[tabKey])
      ? probeModelByPool[tabKey]
      : candidates[0];
    if (!chosen) {
      if (!silent) {
        pushToast('warn', `${stat.meta.label} 暂无可用模型目录，请先在资源调度同步模型目录`);
      }
      return false;
    }
    setProbingKey(tabKey);
    const t0 = performance.now();
    let ok = false;
    let ms = 0;
    let label = '调用失败';
    try {
      const res = await api.apiServer.modelProbe(tabKey, chosen);
      ok = res.ok;
      ms = res.ms || Math.max(1, Math.round(performance.now() - t0));
      label = res.detail;
    } catch (err) {
      ms = Math.max(1, Math.round(performance.now() - t0));
      label = `${chosen} · ${String(err).slice(0, 80)}`;
    }
    const slot: ProbeSlot = { ok, ms, label: `${new Date().toTimeString().slice(0, 8)} · ${label} (${ms} ms)` };
    setManualProbes((prev) => {
      const next = { ...prev, [tabKey]: [...(prev[tabKey] ?? []), slot].slice(-24) };
      saveStoredProbes(next);
      return next;
    });
    setProbingKey(null);
    return ok;
  }, [stats, modelsForPool, probeModelByPool, pushToast]);

  const runProbeAll = useCallback(async () => {
    const targets = stats.filter((s) => s.total > 0 && modelsForPool(s.meta.key).length > 0);
    if (targets.length === 0) {
      pushToast('info', '当前没有同时具备账号与模型目录的平台可测');
      return;
    }
    let okCount = 0;
    for (const s of targets) {
      if (await runProbe(s.meta.key, true)) okCount++;
    }
    pushToast(
      okCount === targets.length ? 'success' : 'warn',
      `已完成 ${targets.length} 个平台模型调用测活（成功 ${okCount}/${targets.length}）`,
    );
  }, [stats, modelsForPool, runProbe, pushToast]);

  const probeRows = useMemo(() => {
    return stats.map((st) => {
      const poolMatch = st.meta.key;
      const fromLogs: ProbeSlot[] = recentLogs
        .filter((l) => {
          if (poolMatch === 'qoder-cn') return l.pool === 'qoder';
          return l.pool === poolMatch;
        })
        .slice(0, 24)
        .reverse()
        .map((l) => ({
          ok: l.status >= 200 && l.status < 400,
          ms: l.durationMs || l.ttfbMs || 0,
          label: `${l.date.slice(5)} ${l.time} · ${l.model || '—'} · HTTP ${l.status} (${l.durationMs || 0} ms)`,
        }));
      const merged = [...fromLogs, ...(manualProbes[st.meta.key] ?? [])].slice(-24);
      const last = merged[merged.length - 1] ?? null;
      const okCnt = merged.filter((m) => m.ok).length;
      const uptime = merged.length ? `${Math.round((okCnt / merged.length) * 100)}%` : '—';
      const status: 'ok' | 'warn' | 'fail' | 'off' | 'empty' =
        st.total === 0 && fromLogs.length === 0
          ? 'empty'
          : !last
          ? 'off'
          : !last.ok
          ? 'fail'
          : last.ms > 3000
          ? 'warn'
          : 'ok';
      return { stat: st, slots: merged, last, uptime, status };
    });
  }, [stats, recentLogs, manualProbes]);

  const qoderGlobalStat = stats.find((s) => s.meta.key === 'qoder-global');

  return (
    <div className="animate-fade-in space-y-4">
      {/* 顶部标题栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">全局概览</h1>
          <p className="text-xs text-slate-400 dark:text-zinc-500">
            统一汇总 {stats.length} 个已启用平台/区域 · Qoder 国内与国际已独立拆分 · {today}
          </p>
        </div>
        <button
          type="button"
          className="btn-outline"
          disabled={loading}
          onClick={() => void refresh()}
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> 刷新
        </button>
      </div>

      {/* Bento 第一行：左 1 个健康仪表盘 + 右 3 个 KPI Sparkline & 30 天 Tracker */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <HealthGauge
            score={healthScore}
            healthyAcc={totalHealthy}
            totalAcc={totalAcc}
            alerts={totalAlerts}
            sweepTick={sweepTick}
            onSweep={() => setSweepTick((n) => n + 1)}
          />
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          {/* 3 个紧凑 KPI 卡 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="card flex flex-col justify-between gap-2 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 dark:text-zinc-500">
                <span>总账号数</span>
                <span>{stats.length} 个入口</span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="text-2xl font-bold tabular-nums">{totalAcc}</span>
                <MiniSparkline
                  id="ov-sp-acc"
                  color="#6366f1"
                  values={stats.map((s) => s.total).length >= 2 ? stats.map((s) => s.total) : [0, totalAcc]}
                />
              </div>
            </div>
            <div className="card flex flex-col justify-between gap-2 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 dark:text-zinc-500">
                <span>总积分粗算</span>
                <span>跨平台</span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="text-2xl font-bold tabular-nums">{fmtCompact(totalCredits)}</span>
                <MiniSparkline
                  id="ov-sp-cr"
                  color="#10b981"
                  values={trendData.map((t) => t.ok)}
                />
              </div>
            </div>
            <div className="card flex flex-col justify-between gap-2 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 dark:text-zinc-500">
                <span>上游池开启</span>
                <span>网关 /v1</span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="text-2xl font-bold tabular-nums">
                  {poolOnCount}
                  <span className="ml-1 text-sm font-normal text-slate-400 dark:text-zinc-500">/ {stats.length}</span>
                </span>
                <div className="flex flex-wrap items-center gap-1 pb-1">
                  {stats.map((s) => (
                    <span
                      key={s.meta.key}
                      title={`${s.meta.label}：${s.poolOn ? '池已开启' : '池未开启'}`}
                      className="h-3 w-3 rounded-full border border-slate-300 dark:border-zinc-700"
                      style={{ backgroundColor: s.poolOn ? s.meta.color : 'transparent' }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 30 天签到状态条（Tremor Tracker 风） */}
          <div className="card flex flex-1 flex-col justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold">近 30 天签到状态条</div>
                <div className="truncate text-xs text-slate-400 dark:text-zinc-500">
                  {trackerHover ?? `悬停任意色块查看明细 · 全成 ${trackerStats.okDays} 天 / 部分 ${trackerStats.warnDays} 天 / 失败 ${trackerStats.failDays} 天`}
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                成功率 {trackerStats.rate}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {trackerStats.items.map((it) => {
                const cls =
                  it.st === 'ok'
                    ? 'bg-emerald-500/85'
                    : it.st === 'warn'
                    ? 'bg-amber-500/90'
                    : it.st === 'fail'
                    ? 'bg-rose-500/90'
                    : 'bg-slate-200 dark:bg-zinc-800';
                return (
                  <span
                    key={it.date}
                    onMouseEnter={() => setTrackerHover(it.tip)}
                    onMouseLeave={() => setTrackerHover(null)}
                    className={`h-7 flex-1 cursor-pointer rounded-sm transition hover:scale-y-110 ${cls}`}
                  />
                );
              })}
            </div>
            <div className="flex items-center justify-between text-xs text-slate-400 dark:text-zinc-500">
              <span>30 天前</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-emerald-500" />全成</span>
                <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-amber-500" />部分</span>
                <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-rose-500" />失败</span>
                <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-slate-200 dark:bg-zinc-800" />无记录</span>
              </div>
              <span>今天</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bento 第二行：左 平台资产分布清单 + 右 近 7 天趋势图 & 待处理提醒 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="card space-y-4 p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold">各平台资产分布与状态</div>
              <div className="text-xs text-slate-400 dark:text-zinc-500">分段横条展示积分占比 · 点击任意行直达账号管理</div>
            </div>
            <span className="text-xs text-slate-400 dark:text-zinc-500">隐藏平台可在左下角系统设置开启</span>
          </div>

          <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
            {totalCredits > 0 ? (
              stats.map((s) => {
                const w = (s.credits / totalCredits) * 100;
                if (w <= 0) return null;
                return (
                  <div
                    key={s.meta.key}
                    title={`${s.meta.label}: ${Math.round(s.credits).toLocaleString('en-US')} (${w.toFixed(1)}%)`}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                    style={{ width: `${w}%`, backgroundColor: s.meta.color }}
                  />
                );
              })
            ) : (
              <div className="h-full w-full bg-slate-200 dark:bg-zinc-800" />
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-zinc-800">
            {stats.map((s) => (
              <button
                key={s.meta.key}
                type="button"
                onClick={() => onJump('accounts', s.meta.key)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-3 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-zinc-800/60"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.meta.color }} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{s.meta.label}</div>
                    <div className="truncate text-slate-400 dark:text-zinc-500">{s.meta.endpoint}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="hidden tabular-nums text-slate-500 sm:inline dark:text-zinc-400">{s.total} 号</span>
                  <span className="min-w-[54px] text-right font-semibold tabular-nums">
                    {s.credits > 0 ? Math.round(s.credits).toLocaleString('en-US') : '—'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 ${
                      s.poolOn
                        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                        : 'border border-slate-200 text-slate-400 dark:border-zinc-700 dark:text-zinc-500'
                    }`}
                  >
                    {s.poolOn ? '池开' : '池关'}
                  </span>
                  <ArrowRight size={14} className="text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="card flex-1 space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold">近 7 天签到趋势</div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setTrendMode('ok')}
                  className={`rounded-md px-2.5 py-1 ${trendMode === 'ok' ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100' : 'text-slate-500 dark:text-zinc-400'}`}
                >
                  成功
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMode('fail')}
                  className={`rounded-md px-2.5 py-1 ${trendMode === 'fail' ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100' : 'text-slate-500 dark:text-zinc-400'}`}
                >
                  失败
                </button>
              </div>
            </div>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ovTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={trendMode === 'ok' ? '#10b981' : '#f43f5e'} stopOpacity={0.28} />
                      <stop offset="100%" stopColor={trendMode === 'ok' ? '#10b981' : '#f43f5e'} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    formatter={(v: number) => [`${v} 次`, trendMode === 'ok' ? '成功' : '失败']}
                  />
                  <Area
                    type="monotone"
                    dataKey={trendMode}
                    stroke={trendMode === 'ok' ? '#10b981' : '#f43f5e'}
                    strokeWidth={2}
                    fill="url(#ovTrendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card space-y-2 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-zinc-400">
              <AlertTriangle size={13} className="text-amber-500" />
              <span>待处理提醒</span>
            </div>
            {stats.filter((s) => s.alerts > 0).map((s) => (
              <button
                key={`al-${s.meta.key}`}
                type="button"
                onClick={() => onJump('accounts', s.meta.key)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-left text-xs text-amber-800 hover:border-amber-400 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              >
                <span>{s.meta.label}：{s.alerts} 个账号过期或需重登</span>
                <span className="font-medium underline">去处理</span>
              </button>
            ))}
            {qoderGlobalStat && !qoderGlobalStat.poolOn && (
              <button
                type="button"
                onClick={() => onJump('api-service', 'qoder-global')}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-left text-xs text-sky-800 hover:border-sky-400 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300"
              >
                <span>Qoder 国际独立池（qoder-global）尚未开启</span>
                <span className="font-medium underline">去开启</span>
              </button>
            )}
            {totalAlerts === 0 && (!qoderGlobalStat || qoderGlobalStat.poolOn) && (
              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-400 dark:bg-zinc-900 dark:text-zinc-500">
                当前无异常提醒，各平台状态正常
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bento 第三行：sub2api 风格 · 上游健康监控（被动日志 + 只读手动测活） */}
      <div className="card space-y-3.5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Activity size={16} className="text-emerald-500" />
              <span className="text-sm font-semibold">上游健康监控</span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                仅测模型真实调用（max_tokens=1）
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400 dark:text-zinc-500">
              {probeHover ?? '悬停任意色条查看模型响应耗时与状态 · 仅手动触发，不测试额度/域名'}
            </p>
          </div>
          <button
            type="button"
            disabled={probingKey !== null}
            onClick={() => void runProbeAll()}
            className="btn-outline"
          >
            {probingKey !== null ? <RefreshCw size={14} className="animate-spin" /> : <Activity size={14} />}
            全部测活
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-zinc-800">
          {probeRows.map(({ stat, slots, last, uptime, status }) => {
            const padCount = Math.max(0, 24 - slots.length);
            const badgeCls =
              status === 'ok'
                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                : status === 'warn'
                ? 'border border-amber-300 text-amber-600 dark:border-amber-500/40 dark:text-amber-400'
                : status === 'fail'
                ? 'border border-rose-300 text-rose-600 dark:border-rose-500/40 dark:text-rose-400'
                : 'border border-slate-200 text-slate-400 dark:border-zinc-700 dark:text-zinc-500';
            const badgeTxt =
              status === 'ok'
                ? '活跃'
                : status === 'warn'
                ? '慢响应'
                : status === 'fail'
                ? '异常'
                : status === 'empty'
                ? '无账号'
                : '待探测';

            return (
              <div key={stat.meta.key} className="grid grid-cols-1 gap-3 py-3 md:grid-cols-12 md:items-center">
                <div className="min-w-0 md:col-span-3">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{stat.meta.label}</span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${badgeCls}`}>{badgeTxt}</span>
                  </div>
                  <div className="truncate text-xs text-slate-400 dark:text-zinc-500">{stat.meta.endpoint}</div>
                </div>

                <div className="flex items-center gap-0.5 md:col-span-4">
                  {Array.from({ length: padCount }).map((_, idx) => (
                    <span
                      key={`pad-${idx}`}
                      className="h-5 flex-1 rounded-sm bg-slate-100 dark:bg-zinc-800/70"
                    />
                  ))}
                  {slots.map((sl, idx) => (
                    <span
                      key={`sl-${idx}`}
                      onMouseEnter={() => setProbeHover(`${stat.meta.label} · ${sl.label}`)}
                      onMouseLeave={() => setProbeHover(null)}
                      className={`h-5 flex-1 cursor-pointer rounded-sm transition hover:opacity-80 ${
                        !sl.ok ? 'bg-rose-500' : sl.ms > 3000 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between gap-3 text-xs tabular-nums md:col-span-2 md:justify-end">
                  <span className={last && last.ms > 3000 ? 'font-semibold text-amber-500' : 'text-slate-600 dark:text-zinc-300'}>
                    {last ? `${last.ms} ms` : '—'}
                  </span>
                  <span className="w-10 text-right text-slate-400 dark:text-zinc-500">{uptime}</span>
                </div>

                <div className="flex items-center justify-end gap-2 text-xs md:col-span-3">
                  {(() => {
                    const models = modelsForPool(stat.meta.key);
                    const sel =
                      probeModelByPool[stat.meta.key] && models.includes(probeModelByPool[stat.meta.key])
                        ? probeModelByPool[stat.meta.key]
                        : models[0] ?? '';
                    return (
                      <>
                        <select
                          aria-label={`${stat.meta.label} 测活模型`}
                          value={sel}
                          disabled={models.length === 0 || probingKey !== null}
                          onChange={(e) =>
                            setProbeModelByPool((prev) => ({ ...prev, [stat.meta.key]: e.target.value }))
                          }
                          className="h-7 min-w-0 max-w-[160px] flex-1 truncate rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-brand-500 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          {models.length === 0 ? (
                            <option value="">无模型</option>
                          ) : (
                            models.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))
                          )}
                        </select>
                        <button
                          type="button"
                          disabled={probingKey !== null || stat.total === 0 || !sel}
                          title={
                            stat.total === 0
                              ? '该平台暂无账号'
                              : !sel
                              ? '暂无可用模型'
                              : `发送 max_tokens=1 实测 ${stat.meta.label} 模型 ${sel}`
                          }
                          onClick={() => void runProbe(stat.meta.key)}
                          className="shrink-0 whitespace-nowrap rounded-md border border-slate-200 px-2.5 py-1 transition hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:hover:border-zinc-500"
                        >
                          {probingKey === stat.meta.key ? '测活中…' : '测活'}
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
