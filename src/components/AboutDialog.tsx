import { useEffect, useRef, useState } from 'react';
import {
  Github,
  ExternalLink,
  RefreshCw,
  Copy,
  Check,
  ArrowUpCircle,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Modal } from './ui';
import { BrandMark } from './BrandMark';
import { api } from '../lib/tauri';
import { copyText } from '../lib/clipboard';
import {
  APP_NAME,
  APP_TAGLINE,
  APP_OVERVIEW,
  APP_MAINTAINER,
  APP_COPYRIGHT,
  APP_DISCLAIMER,
  LINK_GITHUB,
  LINK_REPO,
  LINK_UPSTREAM,
  APP_VERSION,
} from '../lib/about';

export interface AppUpdateInfo {
  current_version: string;
  latest_version: string | null;
  has_update: boolean;
  release_url: string;
  release_notes: string | null;
  published_at: string | null;
  checked_at: number;
  error: string | null;
  can_self_update?: boolean;
}

const UPGRADE_CMD = 'docker compose pull && docker compose up -d';

export default function AboutDialog({
  open,
  onClose,
  updateInfo,
  onUpdateInfo,
}: {
  open: boolean;
  onClose: () => void;
  updateInfo?: AppUpdateInfo | null;
  onUpdateInfo?: (info: AppUpdateInfo) => void;
}) {
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeStatus, setUpgradeStatus] = useState<string | null>(null);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current != null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => stopPolling, []);

  const handleCheck = async () => {
    setChecking(true);
    try {
      const info = await api.misc.checkUpdate(true);
      onUpdateInfo?.(info);
    } catch {
      /* 静默降级 */
    } finally {
      setChecking(false);
    }
  };

  const handleCopyCmd = async () => {
    if (await copyText(UPGRADE_CMD)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleTriggerUpgrade = async () => {
    if (upgrading) return;
    stopPolling();
    setUpgrading(true);
    setUpgradeError(null);
    setUpgradeStatus('正在向自动更新服务下发升级指令…');
    const oldVersion = updateInfo?.current_version ?? APP_VERSION;

    try {
      const msg = await api.misc.triggerUpdate();
      setUpgradeStatus(msg);
    } catch (e) {
      setUpgrading(false);
      setUpgradeStatus(null);
      setUpgradeError(String(e));
      return;
    }

    // 轮询 /health 与版本接口，检测到容器重启或版本号变更后自动刷新页面进入新版
    let attempts = 0;
    let sawRestart = false;
    pollTimerRef.current = window.setInterval(async () => {
      attempts += 1;
      if (attempts > 30) {
        stopPolling();
        setUpgrading(false);
        setUpgradeStatus(null);
        setUpgradeError(
          '等待超时（90s）仍未检测到版本变化。请确认部署镜像使用 :latest 标签，或查看 watchtower 日志。',
        );
        return;
      }
      try {
        const res = await fetch('/health', { cache: 'no-store' });
        if (!res.ok) {
          sawRestart = true;
          setUpgradeStatus('容器正在重启切换至新版本，请稍候…');
          return;
        }
        if (sawRestart) {
          stopPolling();
          setUpgradeStatus('新版本已启动，正在自动刷新页面…');
          window.setTimeout(() => window.location.reload(), 600);
          return;
        }
        if (attempts >= 3) {
          const info = await api.misc.checkUpdate(false).catch(() => null);
          if (info && info.current_version !== oldVersion) {
            stopPolling();
            setUpgradeStatus(`已升级至 v${info.current_version}，正在自动刷新页面…`);
            window.setTimeout(() => window.location.reload(), 600);
          }
        }
      } catch {
        sawRestart = true;
        setUpgradeStatus('容器正在重启切换至新版本，请稍候…');
      }
    }, 3000);
  };

  return (
    <Modal open={open} onClose={onClose} title="关于">
      <div className="space-y-4 text-sm text-slate-600 dark:text-zinc-300">
        {/* 品牌头 */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark size={44} iconSize={24} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-base font-bold text-slate-800 dark:text-zinc-100">
                {APP_NAME}
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
                  v{APP_VERSION}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">{APP_TAGLINE}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCheck()}
            disabled={checking || upgrading}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw size={12} className={checking ? 'animate-spin' : ''} />
            {checking ? '检查中…' : '检查更新'}
          </button>
        </div>

        {/* 版本更新状态 */}
        {updateInfo?.has_update && updateInfo.latest_version ? (
          <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <ArrowUpCircle size={14} />
                发现新版本 v{updateInfo.latest_version}
              </span>
              <a
                href={updateInfo.release_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-emerald-700 underline underline-offset-2 hover:text-emerald-600 dark:text-emerald-300"
              >
                查看发布说明 <ExternalLink size={11} />
              </a>
            </div>
            {updateInfo.release_notes && (
              <p className="whitespace-pre-line text-[11px] leading-relaxed text-slate-600 dark:text-zinc-300">
                {updateInfo.release_notes}
              </p>
            )}
            {updateInfo.can_self_update ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTriggerUpgrade()}
                    disabled={upgrading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {upgrading ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <ArrowUpCircle size={13} />
                    )}
                    {upgrading ? '正在更新…' : `立即在线升级至 v${updateInfo.latest_version}`}
                  </button>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    需使用 <code className="font-mono">:latest</code> 镜像标签
                  </span>
                </div>
                {upgradeStatus && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:bg-zinc-900/80 dark:text-emerald-300">
                    <Loader2 size={12} className="shrink-0 animate-spin" />
                    <span>{upgradeStatus}</span>
                  </div>
                )}
                {upgradeError && (
                  <div className="flex items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                    <AlertCircle size={13} className="mt-0.5 shrink-0" />
                    <span>{upgradeError}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:bg-zinc-900/80 dark:text-zinc-200">
                  <span className="truncate">{UPGRADE_CMD}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCmd()}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-sans text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    {copied ? '已复制' : '复制升级命令'}
                  </button>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  如需网页一键升级，请使用 <code className="font-mono">docker compose --profile auto-update up -d</code> 并配置 <code className="font-mono">AIWORK_UPDATE_TOKEN</code>。
                </div>
              </div>
            )}
          </div>
        ) : updateInfo?.latest_version ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-zinc-900/70 dark:text-zinc-400">
            <span className="flex items-center gap-2">
              当前已是最新版本（v{updateInfo.latest_version}）
              {updateInfo.can_self_update && (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-300">
                  已启用在线升级
                </span>
              )}
            </span>
            <a
              href={updateInfo.release_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-700 dark:hover:text-zinc-200"
            >
              Releases <ExternalLink size={11} />
            </a>
          </div>
        ) : updateInfo?.error ? (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-400 dark:bg-zinc-900/70 dark:text-zinc-500">
            {updateInfo.error}
          </div>
        ) : null}

        {/* 概述 */}
        <div>
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-zinc-500">概述</div>
          <p className="leading-relaxed">{APP_OVERVIEW}</p>
        </div>

        {/* 链接（Web 版：新窗口打开） */}
        <div className="flex flex-wrap gap-2">
          <a
            href={LINK_GITHUB}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium transition hover:bg-slate-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <Github size={14} /> GitHub
          </a>
          <a
            href={LINK_REPO}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium transition hover:bg-slate-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <Github size={14} /> QuotaDeck 仓库
          </a>
          <a
            href={LINK_UPSTREAM}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium transition hover:bg-slate-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <ExternalLink size={14} /> 上游原项目
          </a>
        </div>

        {/* 维护与版权（保留 MIT 原作者版权声明） */}
        <div className="space-y-0.5 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
          <div>维护 / 二次开发：{APP_MAINTAINER}</div>
          <div>{APP_COPYRIGHT}</div>
          <div className="pt-1 text-[11px] leading-relaxed text-slate-400 dark:text-zinc-500">{APP_DISCLAIMER}</div>
        </div>
      </div>
    </Modal>
  );
}
