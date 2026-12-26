import { List } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import UsageStatsPanel from '../components/api/UsageStatsPanel';
import { ApiRecentRequests } from './Logs';

/** 全平台使用记录：汇总用量统计 + 逐条 API 调用流水（默认合并全部通道，不区分平台） */
export default function UsageRecords() {
  return (
    <div className="animate-fade-in space-y-4">
      <PageHeader
        title="使用记录"
        desc="全平台汇总用量统计与逐条调用记录，默认合并所有通道"
      />
      <UsageStatsPanel />
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/70 px-4 py-3 dark:border-zinc-800">
          <List size={16} className="text-brand-500" />
          <h3 className="text-sm font-semibold text-slate-800 dark:text-zinc-100">调用记录</h3>
          <span className="text-xs text-slate-400">
            按时间倒序展示全平台 API 请求流水，悬停账号可查看调用 Key
          </span>
        </div>
        <ApiRecentRequests defaultDays={7} />
      </div>
    </div>
  );
}
