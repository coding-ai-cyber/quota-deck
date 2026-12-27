# QuotaDeck

自部署多平台 AI 账号池、健康监控与统一 API 网关控制台 · React 18 + Rust axum 单体服务 + 多架构 Docker 一键部署。

- **仓库地址**：[github.com/coding-ai-cyber/quota-deck](https://github.com/coding-ai-cyber/quota-deck)
- **镜像支持**：`linux/amd64`、`linux/arm64`（GitHub Actions 自动构建发布，常驻内存约 20MB）

> 统一接入 **Trae / WorkBuddy（国内）/ Buddy 国际（workbuddy.ai）/ Qoder 国内 / Qoder 国际 / CodeArts（华为云码道）** 以及任意 **OpenAI 兼容自定义上游**，提供统一工作台、健康仪表盘、每日定时签到、全平台使用记录，并内嵌 **OpenAI / Anthropic / Codex Responses 三协议兼容 API 网关**。
>
> ⚠️ 本工具与上述各官方平台均无任何关联，仅供学习研究与个人自用。请仅管理本人合法持有的账号，遵守对应平台服务条款，风险自担。

## 核心特性

- **统一工作台 & 全局概览**：综合健康仪表盘、多平台积分占比分布、近 30 天签到状态条、近 7 天签到趋势，以及基于真实模型调用（`max_tokens=1`）的上游健康监控
- **6 平台 / 区域账号池管理**：
  - 独立拆分为 **Trae、Buddy 国内、Buddy 国际、Qoder 国内、Qoder 国际、CodeArts**；可在系统设置中按需显隐平台
  - 支持 OAuth / 扫码 / PAT / JSON 批量导入（含 `workbuddy2api-hub` 导出格式兼容）、凭据自动续期、失效一键重新授权
  - 支持**单账号模型实测**与**单账号暂停/恢复调度**（暂停仅跳过网关流量，不影响签到、积分同步与凭据续期）
- **全平台使用记录**：独立左侧「使用记录」页面，默认不区分平台合并展示请求总数、成功率、Token 消耗、首字延迟（TTFT）、Top 5 模型统计与逐条 API 调用流水
- **多协议统一 API 网关**：兼容 `/v1/chat/completions`、`/v1/messages`（Anthropic）与 `/v1/responses`，支持 `ck_` 子 Key 权限与配额、智能路由与模型前缀锁池（如 `trae/`、`buddy/`、`buddy-ai/`、`qoder/`、`qoder-global/`、`custom/`）、自定义模型多上游负载均衡与熔断主备
- **内置定时调度与通知**：后台单线程错峰执行每日签到、凭据续期、积分快照与目录同步；支持 Bark / Server酱 / Webhook 推送
- **版本检测与在线一键升级**：自动检查 GitHub Releases 新版本并在侧栏提醒；配合可选 `watchtower` 边车支持网页内点击 **「立即在线升级」** 与每日定时静默更新

## 快速开始

前置：Docker 20.10+ 与 Docker Compose v2。

### 方式一：Docker Compose 部署（推荐）

```bash
mkdir -p quotadeck && cd quotadeck
curl -fsSLO https://raw.githubusercontent.com/coding-ai-cyber/quota-deck/docker_main/docker-compose.yml

# 创建 .env（强烈建议固定 AIWORK_ADMIN_TOKEN 与 AIWORK_VAULT_KEY）
cat > .env <<'EOF'
# 海外服务器默认直连 GHCR；国内服务器建议使用南大镜像源加速：
# AIWORK_IMAGE=ghcr.nju.edu.cn/coding-ai-cyber/quota-deck:latest
AIWORK_PORT=8080
AIWORK_ADMIN_TOKEN=请替换为随机强密码
AIWORK_VAULT_KEY=请替换为固定随机密钥_切勿丢失
EOF
chmod 600 .env

docker compose up -d
```

等待容器变为 `healthy` 后，浏览器访问 `http://<服务器IP>:8080`，输入 `AIWORK_ADMIN_TOKEN` 登录（如 `.env` 留空，可用 `docker exec quotadeck cat /app/data/conf/admin_token` 查看自动生成的令牌）。

### 方式二：开启「网页一键在线升级 + 每日自动更新」

如需在收到新版本提醒后**直接在网页「关于」弹窗点击升级按钮自动拉镜重启**（并附带每日凌晨 04:00 定时检查），请确保：

1. `AIWORK_IMAGE` 使用 `:latest`（默认即 `:latest`，不要锁定固定小版本号）；
2. `.env` 中已固定 `AIWORK_VAULT_KEY`，并补充一个随机的 `AIWORK_UPDATE_TOKEN`：

```bash
# 在 .env 中追加（仅容器内网校验使用，不对外暴露端口）
AIWORK_UPDATE_TOKEN=请替换为另一串随机密钥
# 国内服务器如拉取 Docker Hub 较慢，可额外指定 Watchtower 镜像加速源：
# WATCHTOWER_IMAGE=docker.m.daocloud.io/containrrr/watchtower:latest
```

3. 使用 `auto-update` profile 启动：

```bash
docker compose --profile auto-update up -d
```

> 安全说明：`quotadeck` 主容器不挂载宿主机 `/var/run/docker.sock`；仅内网 `watchtower` 边车挂载并启用了 `WATCHTOWER_LABEL_ENABLE=true`（只允许更新带 `com.centurylinklabs.watchtower.enable=true` 标签的容器）。未启用此 profile 时，网页端会自动降级为提供手动升级命令复制。

### 方式三：单容器 `docker run` 快速体验

```bash
mkdir -p data
docker run -d --name quotadeck \
  -p 8080:8080 \
  -v "$PWD/data:/app/data" \
  -e AIWORK_ADMIN_TOKEN="你的管理令牌" \
  -e AIWORK_VAULT_KEY="你的固定加密密钥" \
  --restart unless-stopped \
  ghcr.io/coding-ai-cyber/quota-deck:latest
```

国内机器可将镜像替换为 `ghcr.nju.edu.cn/coding-ai-cyber/quota-deck:latest`。

## 环境变量说明

| 环境变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `AIWORK_IMAGE` | `ghcr.io/coding-ai-cyber/quota-deck:latest` | 容器镜像地址；国内建议 `ghcr.nju.edu.cn/coding-ai-cyber/quota-deck:latest` |
| `AIWORK_PORT` | `8080` | 宿主机映射端口（Compose）及容器内健康检查端口 |
| `AIWORK_LISTEN_ADDR` | `0.0.0.0:8080` | 服务监听地址 |
| `AIWORK_ADMIN_TOKEN` | 空（自动生成） | 控制台登录令牌；生产环境强烈建议显式注入强随机值 |
| `AIWORK_VAULT_KEY` | 空（自动生成） | 账号凭据加密主密钥；**容器重建/升级必须保持一致**，丢失将无法解密已有凭据 |
| `AIWORK_UPDATE_TOKEN` | 空（关闭） | 网页一键在线升级令牌，与 `watchtower` 边车共用，留空则仅显示手动升级命令 |
| `AIWORK_UPDATE_WEBHOOK_URL` | `http://watchtower:8080/v1/update` | 内网 Watchtower HTTP API 触发地址（仅在 `AIWORK_UPDATE_TOKEN` 非空时生效） |
| `AIWORK_MAX_BODY_BYTES` | `8388608`（8MiB） | 单请求体上限（范围 256KiB–64MiB），超长上下文/多图遇 413 可适当调大 |
| `TZ` | `Asia/Shanghai` | 定时签到、续期与日志使用的本地时区 |

> ⚠️ **备份提醒**：迁移或升级前，请务必**同时备份 `./data` 目录与 `.env` 文件**（凭据密文与 `AIWORK_VAULT_KEY` / `conf/vault_key.bin` 缺一不可）。

## 手动升级

```bash
docker compose pull && docker compose up -d
```

镜像标签说明：`latest`（最新正式版）· `2.x.y`（固定版本）· `2.x` / `2`（大/次版本滚动）· `docker_main`（主分支最新构建）· `sha-xxxxxxx`（提交快照）。

## 本地开发

前置：Node.js 20+、Rust 1.90+。

```bash
npm install && npm run dev   # 前端开发服务（代理 /api /v1 → 127.0.0.1:7864）
cargo run -p aiwork-server   # Rust 后端服务
npm test                     # 前端 Vitest 单测
npm run build                # 前端 TypeScript + Vite 构建
cargo test --workspace       # Rust 工作区单测
```

## 文档

- [服务端部署指南](docs/server-deploy.md) — 反向代理 / HTTPS / IP 白名单 / 数据备份与恢复
- [用户手册](docs/user-manual.md) — 账号 / 签到 / 积分 / API 网关与调度配置说明

## 开源协议与致谢

本项目采用 [MIT License](LICENSE) 开源。

QuotaDeck 基于 [smart-open/TraeWorkAssistant](https://github.com/smart-open/TraeWorkAssistant)（`Copyright (c) 2026 朱天伟`）Fork 并进行独立二次开发，遵循 MIT 协议完整保留原仓库 [LICENSE](LICENSE) 与原作者版权声明。
