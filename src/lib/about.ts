import { version } from '../../package.json';

/** 应用品牌与关于信息（集中管理，改名只改这里）；版本号单一来源 package.json */
export const APP_NAME = 'QuotaDeck';
export const APP_VERSION = version;
export const APP_TAGLINE = 'Unified AI Pool & Quota Dashboard';
export const APP_OVERVIEW =
  '自部署多平台 AI 账号池与配额控制台（React 18 + Rust axum 单体服务）。' +
  '统一管理 Trae、WorkBuddy、Qoder（国内 / 国际）、CodeArts 与自定义上游，提供健康监控、定时签到与 OpenAI / Anthropic 兼容网关。';
export const APP_MAINTAINER = 'coding-ai-cyber';
export const APP_COPYRIGHT = '基于 smart-open/TraeWorkAssistant · Copyright © 2026 朱天伟 · MIT License';
export const APP_DISCLAIMER =
  '本工具与 Trae / WorkBuddy / Qoder / CodeArts 等官方均无关联，仅供学习研究，请仅管理本人合法持有的账号，风险自担。';

export const LINK_GITHUB = 'https://github.com/coding-ai-cyber';
export const LINK_REPO = 'https://github.com/coding-ai-cyber/quota-deck';
export const LINK_UPSTREAM = 'https://github.com/smart-open/TraeWorkAssistant';
