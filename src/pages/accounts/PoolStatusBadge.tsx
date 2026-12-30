import { useEffect, useState } from 'react';
import { Ban, BatteryLow, ShieldAlert, Snowflake } from 'lucide-react';
import { Badge } from '../../components/ui';
import { CooldownBadge } from './CooldownBadge';
import type { PoolStatus } from '../../types';

function fmtRemaining(secs: number): string {
  if (secs <= 0) return '';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h > 0 ? `${h}h${m}m` : m > 0 ? `${m}m${String(s).padStart(2, '0')}s` : `${s}s`;
}

function fmtLocalTime(ts: number): string {
  return new Date(ts * 1000).toLocaleString('zh-CN', { hour12: false });
}

/** 单账号 × 单模型限流冷却徽标（倒计时每秒跳字，悬停显示全部冻结模型与解冻时刻） */
function ModelCooldownBadge({ items }: { items: { model: string; until: number; reason?: string }[] }) {
  const [, setTick] = useState(0);
  const nowSec = Math.floor(Date.now() / 1000);
  const active = items.filter((c) => c.until > nowSec);
  const ticking = active.length > 0;
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [ticking]);
  if (active.length === 0) return null;
  const soonest = active.reduce((a, b) => (a.until <= b.until ? a : b));
  const remain = fmtRemaining(soonest.until - nowSec);
  const extra = active.length > 1 ? ` +${active.length - 1}` : '';
  const isEdge401 = soonest.reason === 'edge_401';
  const title = [
    isEdge401
      ? 'APISIX 边缘 HTML 401（非 429 限流）：短冷却后重试；若反复出现请断开其他端并点击右侧「重新登录」'
      : '单模型限流冷却（不影响该账号调用其他模型）：',
    ...active.map((c) =>
      `· ${c.model}${c.reason === 'edge_401' ? ' [401]' : ''}：${isEdge401 ? '重试' : '解冻'}时间 ${fmtLocalTime(c.until)}`,
    ),
  ].join('\n');
  return isEdge401 ? (
    <Badge tone="red" title={title}>
      <ShieldAlert size={12} /> 401重试 {soonest.model}{extra}{remain && ` ${remain}`}
    </Badge>
  ) : (
    <Badge tone="amber" title={title}>
      <Snowflake size={12} /> 冻结 {soonest.model}{extra}{remain && ` ${remain}`}
    </Badge>
  );
}

/**
 * 账号行内「运行期」限流/冷却徽标（issue #178）。
 *
 * 数据源 = pool_status 系命令返回的内存池快照（usePoolStatus 联表按 uid 注入），
 * 与账号 View 持久表签到冷却（CooldownBadge 直连）是两套数据、并存不冲突：
 * - 硬冷却 hard_credit（积分耗尽）：红色「积分耗尽」+ 恢复倒计时（次日 04:00 探测）；
 * - 软冷却 cooling（429 限流默认 60s / PlanLimit 12h / Server 熔断等）：
 *   按冷却原因映射 CooldownBadge 标签，倒计时每秒跳字、到期随 3s 轮询自动消失；
 * - 单模型冷却 model_cooldowns（WB / buddy-ai 429 am_cooldown）：琥珀色「冻结 模型名 倒计时」，
 *   悬停查看全部冻结模型与精确解冻时刻；
 * - 禁用 disabled：灰色「已禁用」——账号被禁用后不参与取号，重新启用即恢复；
 * - 运行态热禁用 sync_disabled（docker 镜像语义）：琥珀色「禁用·运行态」——网关
 *   note_error/一键禁用置位，不参与取号，可重新启用探测恢复（落库 disabled 需重新登录）。
 * 网关未启动 / 账号不在池中 → status=undefined → 不渲染（即无运行期冷却）。
 */
export function PoolStatusBadge({ status }: { status: PoolStatus | undefined }) {
  if (!status) return null;
  const modelCooldowns = status.model_cooldowns ?? [];
  const primary = status.disabled ? (
    <Badge tone="slate" title="账号已禁用：网关取号跳过该账号；在账号管理中重新启用后恢复">
      <Ban size={12} /> 已禁用
    </Badge>
  ) : status.sync_disabled ? (
    <Badge tone="amber" title="网关运行期禁用：转发侧已跳过该账号；可重新启用探测恢复">
      <Ban size={12} /> 禁用·运行态
    </Badge>
  ) : status.hard_credit ? (
    (() => {
      const secs = status.hard_until != null ? status.hard_until - Math.floor(Date.now() / 1000) : 0;
      const remaining =
        secs > 0 ? `${Math.floor(secs / 3600)}h${Math.floor((secs % 3600) / 60)}m` : '';
      return (
        <Badge tone="red" title="积分耗尽（hard_credit）：转发侧已跳过该账号，次日 04:00 自动恢复探测">
          <BatteryLow size={12} /> 积分耗尽{remaining && ` ${remaining}`}
        </Badge>
      );
    })()
  ) : status.cooling && status.cooldown_until ? (
    <CooldownBadge
      type={status.cooldown_reason || 'SoftRate'}
      until={status.cooldown_until}
    />
  ) : null;

  if (!primary && modelCooldowns.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {primary}
      {modelCooldowns.length > 0 && <ModelCooldownBadge items={modelCooldowns} />}
    </span>
  );
}
