import { type ReactNode } from 'react';

export default function PageHeader({
  title,
  desc,
  actions,
  leftExtra,
}: {
  title: string;
  desc?: string;
  actions?: ReactNode;
  /** 左侧区域附加元素（紧跟在标题/描述文字后面） */
  leftExtra?: ReactNode;
}) {
  return (
    <div className="relative z-20 mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="flex shrink-0 items-center gap-3">
        <div className="h-7 w-1 rounded-full bg-gradient-to-b from-brand-500 to-sky-400" />
        <div>
          <h1 className="whitespace-nowrap text-xl font-semibold tracking-tight text-slate-800 dark:text-zinc-100">{title}</h1>
          {(desc || leftExtra) && (
            <div className="mt-1 flex items-center gap-3">
              {desc && <p className="whitespace-nowrap text-sm text-slate-500 dark:text-zinc-400">{desc}</p>}
              {leftExtra}
            </div>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
