import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FolderCog, MoreHorizontal, RefreshCw, Tag } from 'lucide-react';

export interface ToolbarAction {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  danger?: boolean;
}

/**
 * 统一账号页操作栏：主按钮 + 次按钮 + 分段工具轨（刷新 | 分组 | 标签 | 更多）。
 * 替代旧版 7 个等权 outline 方框，拉开与上游视觉差异并确保 1280px 单行收口。
 */
export default function AccountToolbar({
  prefix,
  primary,
  secondary,
  onRefresh,
  refreshing,
  refreshTitle = '刷新',
  group,
  tags,
  moreItems = [],
  extra,
}: {
  prefix?: ReactNode;
  primary: ToolbarAction;
  secondary?: ToolbarAction;
  onRefresh: () => void;
  refreshing?: boolean;
  refreshTitle?: string;
  group?: { onClick: () => void; title?: string };
  tags?: { onClick: () => void; title?: string };
  moreItems?: ToolbarAction[];
  extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {prefix}
      <button
        type="button"
        onClick={primary.onClick}
        disabled={primary.disabled}
        title={primary.title}
        className="btn-primary h-9 px-3.5 text-xs"
      >
        {primary.icon}
        <span>{primary.label}</span>
      </button>

      {secondary && (
        <button
          type="button"
          onClick={secondary.onClick}
          disabled={secondary.disabled}
          title={secondary.title}
          className="btn-outline h-9 px-3 text-xs"
        >
          {secondary.icon}
          <span>{secondary.label}</span>
        </button>
      )}

      {/* 分段工具轨：刷新 | 分组 | 标签 | 更多（导入 / 导出 / 低频维护动作） */}
      <div className="relative z-20 inline-flex h-9 items-center rounded-xl border border-slate-200/90 bg-white/80 p-0.5 shadow-sm backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-900/75">
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          title={refreshTitle}
          aria-label={refreshTitle}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
        </button>

        {(group || tags) && <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-zinc-800" aria-hidden="true" />}

        {group && (
          <button
            type="button"
            onClick={group.onClick}
            title={group.title ?? '分组管理'}
            className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <FolderCog size={14} />
            <span>分组</span>
          </button>
        )}

        {tags && (
          <button
            type="button"
            onClick={tags.onClick}
            title={tags.title ?? '标签管理'}
            className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Tag size={14} />
            <span>标签</span>
          </button>
        )}

        {moreItems.length > 0 && (
          <>
            <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-zinc-800" aria-hidden="true" />
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label="更多操作"
                title="更多操作（导入 / 导出等）"
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  open
                    ? 'bg-slate-100 text-slate-900 dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                }`}
              >
                <MoreHorizontal size={15} />
              </button>
              {open && (
                <div
                  role="menu"
                  className="animate-fade-in absolute right-0 top-10 z-50 min-w-[148px] rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-soft-lg backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95"
                >
                  {moreItems.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      title={item.title}
                      onClick={() => {
                        setOpen(false);
                        item.onClick();
                      }}
                      className={`flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        item.danger
                          ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {extra}
    </div>
  );
}
