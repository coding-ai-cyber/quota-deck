use serde::{Deserialize, Serialize};

use crate::jwt;
use crate::models::Settings;
use crate::state::AppState;

// ---------------- JWT 解析 ----------------

#[derive(Serialize)]
pub struct JwtParseResult {
    pub user_id: Option<String>,
    pub exp_hours: Option<f64>,
    pub exp_timestamp: Option<i64>,
    pub status: String,
}

pub fn jwt_parse(jwt: String) -> JwtParseResult {
    let info = jwt::parse(&jwt);
    let status = jwt::status_of(info.exp_hours).to_string();
    JwtParseResult {
        user_id: info.user_id,
        exp_hours: info.exp_hours,
        exp_timestamp: info.exp_timestamp,
        status,
    }
}

// ---------------- 日志 ----------------

#[derive(Deserialize)]
pub struct LogsOpts {
    #[serde(default)]
    pub log_type: Option<String>,
    #[serde(default)]
    pub date: Option<String>,
    #[serde(default)]
    pub keyword: Option<String>,
    #[serde(default)]
    pub limit: Option<usize>,
}

#[derive(Serialize)]
pub struct LogLine {
    pub time: String,
    pub log_type: String,
    pub message: String,
}

pub fn logs_query(state: &AppState, opts: LogsOpts) -> Vec<LogLine> {
    let files = [
        ("proxy", "proxy.log"),
        ("checkin", "checkin.log"),
        ("switch", "switcher.log"),
        ("app", "app.log"),
    ];
    let mut out = Vec::new();
    for (t, fname) in files {
        if let Some(ref want) = opts.log_type {
            if want != "all" && want != t {
                continue;
            }
        }
        let p = state.path("logs").join(fname);
        if let Ok(bytes) = std::fs::read(&p) {
            let content = String::from_utf8_lossy(&bytes);
            for raw in content.lines() {
                let (time, msg) = split_time(raw);
                if let Some(ref date) = opts.date {
                    if !time.starts_with(date) {
                        continue;
                    }
                }
                if let Some(kw) = &opts.keyword {
                    if !msg.contains(kw) && !time.contains(kw) {
                        continue;
                    }
                }
                out.push(LogLine {
                    time,
                    log_type: t.to_string(),
                    message: msg,
                });
            }
        }
    }
    out.sort_by(|a, b| b.time.cmp(&a.time));
    let limit = opts.limit.unwrap_or(500);
    out.into_iter().take(limit).collect()
}

fn split_time(raw: &str) -> (String, String) {
    let raw = raw.strip_prefix('\u{feff}').unwrap_or(raw);
    if raw.starts_with('[') {
        if let Some(end) = raw.find("] ") {
            let time = raw[1..end].to_string();
            return (time, raw[end + 2..].to_string());
        }
    }
    ("".to_string(), raw.to_string())
}

/// 清理指定类型日志文件（proxy/checkin/switch/app；all 为全清）。
/// 各写入方均为「每次追加时重新打开」，删除后文件按需自动重建，无需特殊处理。
/// 返回实际删除的文件数。
pub fn logs_clear(state: &AppState, log_type: String) -> Result<u32, String> {
    let files = [
        ("proxy", "proxy.log"),
        ("checkin", "checkin.log"),
        ("switch", "switcher.log"),
        ("app", "app.log"),
    ];
    let mut removed = 0u32;
    for (t, fname) in files {
        if log_type != "all" && log_type != t {
            continue;
        }
        let p = state.path("logs").join(fname);
        match std::fs::remove_file(&p) {
            Ok(()) => removed += 1,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(format!("删除 {fname} 失败: {e}")),
        }
    }
    crate::fs_utils::app_log(
        &state.data_dir,
        &format!("已清理日志: {log_type}（删除 {removed} 个文件）"),
    );
    Ok(removed)
}

// ---------------- 设置 ----------------

/// 待取启动通知（一次性）：后端启动期产生的用户可见消息（如分组统一迁移结果）
/// 落 kv("startup_notice")，前端 init 拉取 toast 展示后即删——通知不会因
/// 「事件先于监听注册发出」而丢失，也不会重复弹出。
pub fn startup_notice_take(state: &AppState) -> Option<String> {
    let store = crate::store::db(&state.data_dir);
    let msg: Option<String> = store.kv_get("startup_notice");
    if msg.is_some() {
        let _ = store.kv_delete("startup_notice");
    }
    msg
}

pub fn settings_get(state: &AppState) -> Settings {
    state.settings()
}

pub fn settings_set(state: &AppState, patch: serde_json::Value) -> Result<(), String> {
    // SQLite 化（P2）：app_settings 入 kv 文档（patch 合并语义不变）；
    // 原子读-改-写（移植 main d04de4fc 审查修复）：两段式 kv_get→kv_set 之间
    // 他方写入会被旧快照整体覆盖丢键，读改写改走 kv_update 同一连接锁区完成；
    // 校验 Err 整体放弃写回（语义同先校验后写）
    let store = crate::store::db(&state.data_dir);
    store.kv_update("app_settings", |current| {
        if let (Some(current_obj), Some(patch_obj)) =
            (current.as_object_mut(), patch.as_object())
        {
            for (k, v) in patch_obj {
                // C4：app_order 元素合法性校验——合法键走 models::is_valid_app_key 单一来源
                // （与 state.rs 读取侧归一同谓词），任意字符串不得入库；非法元素剔除 +
                // HashSet 全量去重保序（对齐读取侧，Vec::dedup 只去相邻重复）；
                // 非数组形态不写入（防破坏 Vec<String> 反序列化）
                if k == "app_order" {
                    let Some(arr) = v.as_array() else {
                        continue;
                    };
                    let mut seen = std::collections::HashSet::new();
                    let cleaned: Vec<serde_json::Value> = arr
                        .iter()
                        .filter_map(|x| x.as_str())
                        .filter(|s| crate::models::is_valid_app_key(s))
                        .filter(|s| seen.insert(*s))
                        .map(|s| serde_json::Value::String(s.to_string()))
                        .collect();
                    current_obj.insert(k.clone(), serde_json::Value::Array(cleaned));
                    continue;
                }
                current_obj.insert(k.clone(), v.clone());
            }
        }
        Ok::<_, String>(true)
    })
}

// ---------------- 版本更新检查 ----------------

const UPDATE_RELEASES_API: &str =
    "https://api.github.com/repos/coding-ai-cyber/quota-deck/releases/latest";
const UPDATE_RELEASES_WEB: &str =
    "https://github.com/coding-ai-cyber/quota-deck/releases";
const DEFAULT_UPDATE_WEBHOOK_URL: &str = "http://watchtower:8080/v1/update";
const UPDATE_CACHE_OK_SECS: u64 = 6 * 3600;
const UPDATE_CACHE_ERR_SECS: u64 = 10 * 60;

#[derive(Serialize, Clone, Debug)]
pub struct AppUpdateInfo {
    pub current_version: String,
    pub latest_version: Option<String>,
    pub has_update: bool,
    pub release_url: String,
    pub release_notes: Option<String>,
    pub published_at: Option<String>,
    pub checked_at: i64,
    pub error: Option<String>,
    pub can_self_update: bool,
}

fn parse_self_update_config(token: Option<&str>, url: Option<&str>) -> Option<(String, String)> {
    let tok = token?.trim();
    if tok.is_empty() {
        return None;
    }
    let raw_url = url.map(str::trim).filter(|s| !s.is_empty()).unwrap_or(DEFAULT_UPDATE_WEBHOOK_URL);
    if !raw_url.starts_with("http://") && !raw_url.starts_with("https://") {
        return None;
    }
    Some((raw_url.to_string(), tok.to_string()))
}

fn self_update_config() -> Option<(String, String)> {
    let tok = std::env::var("AIWORK_UPDATE_TOKEN").ok();
    let url = std::env::var("AIWORK_UPDATE_WEBHOOK_URL").ok();
    parse_self_update_config(tok.as_deref(), url.as_deref())
}

fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    let core = trimmed.split(['-', '+']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some((major, minor, patch))
}

pub(crate) fn is_newer_semver(current: &str, latest: &str) -> bool {
    match (parse_semver(current), parse_semver(latest)) {
        (Some(c), Some(l)) => l > c,
        _ => false,
    }
}

fn update_cache() -> &'static std::sync::Mutex<Option<(std::time::Instant, AppUpdateInfo)>> {
    static CACHE: std::sync::OnceLock<
        std::sync::Mutex<Option<(std::time::Instant, AppUpdateInfo)>>,
    > = std::sync::OnceLock::new();
    CACHE.get_or_init(|| std::sync::Mutex::new(None))
}

/// 检查 GitHub Releases 最新版本（6 小时内存缓存，失败 10 分钟负缓存，永不阻塞/报错 500）。
pub fn app_check_update(force: bool) -> AppUpdateInfo {
    let can_self_update = self_update_config().is_some();
    if !force {
        if let Some((at, info)) = update_cache().lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
            let ttl = if info.error.is_some() {
                UPDATE_CACHE_ERR_SECS
            } else {
                UPDATE_CACHE_OK_SECS
            };
            if at.elapsed().as_secs() < ttl {
                let mut cached = info.clone();
                cached.can_self_update = can_self_update;
                return cached;
            }
        }
    }

    let current = env!("CARGO_PKG_VERSION").to_string();
    let now = chrono::Utc::now().timestamp();
    let agent = crate::tasks::http_agent(6);
    let resp = agent
        .get(UPDATE_RELEASES_API)
        .set("Accept", "application/vnd.github+json")
        .set("User-Agent", &format!("QuotaDeck/{current}"))
        .call();

    let info = match resp {
        Ok(r) => match r.into_json::<serde_json::Value>() {
            Ok(v) => {
                let tag = v
                    .get("tag_name")
                    .and_then(|x| x.as_str())
                    .map(|s| s.trim().trim_start_matches(['v', 'V']).to_string())
                    .filter(|s| !s.is_empty());
                let url = v
                    .get("html_url")
                    .and_then(|x| x.as_str())
                    .map(|s| s.to_string())
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| UPDATE_RELEASES_WEB.to_string());
                let notes = v
                    .get("body")
                    .and_then(|x| x.as_str())
                    .map(|s| s.trim())
                    .filter(|s| !s.is_empty())
                    .map(|s| {
                        let chars: String = s.chars().take(600).collect();
                        if s.chars().count() > 600 { format!("{chars}…") } else { chars }
                    });
                let published_at = v
                    .get("published_at")
                    .and_then(|x| x.as_str())
                    .map(|s| s.to_string());
                let has_update = tag
                    .as_deref()
                    .map(|latest| is_newer_semver(&current, latest))
                    .unwrap_or(false);
                AppUpdateInfo {
                    current_version: current,
                    latest_version: tag,
                    has_update,
                    release_url: url,
                    release_notes: notes,
                    published_at,
                    checked_at: now,
                    error: None,
                    can_self_update,
                }
            }
            Err(e) => AppUpdateInfo {
                current_version: current,
                latest_version: None,
                has_update: false,
                release_url: UPDATE_RELEASES_WEB.to_string(),
                release_notes: None,
                published_at: None,
                checked_at: now,
                error: Some(format!("解析版本响应失败: {e}")),
                can_self_update,
            },
        },
        Err(ureq::Error::Status(404, _)) => AppUpdateInfo {
            current_version: current,
            latest_version: None,
            has_update: false,
            release_url: UPDATE_RELEASES_WEB.to_string(),
            release_notes: None,
            published_at: None,
            checked_at: now,
            error: Some("仓库尚未发布 Release".into()),
            can_self_update,
        },
        Err(e) => AppUpdateInfo {
            current_version: current,
            latest_version: None,
            has_update: false,
            release_url: UPDATE_RELEASES_WEB.to_string(),
            release_notes: None,
            published_at: None,
            checked_at: now,
            error: Some(format!("检查更新暂不可用: {e}")),
            can_self_update,
        },
    };

    *update_cache().lock().unwrap_or_else(|e| e.into_inner()) = Some((std::time::Instant::now(), info.clone()));
    info
}

static SELF_UPDATE_RUNNING: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);

struct AtomicFlagReset(&'static std::sync::atomic::AtomicBool);
impl Drop for AtomicFlagReset {
    fn drop(&mut self) {
        self.0.store(false, std::sync::atomic::Ordering::Release);
    }
}

fn trigger_update_url(
    data_dir: &std::path::Path,
    url: String,
    token: String,
    wait_ms: u64,
) -> Result<String, String> {
    use std::sync::atomic::Ordering;
    use std::sync::mpsc::{self, RecvTimeoutError};
    use std::time::Duration;

    if SELF_UPDATE_RUNNING
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .is_err()
    {
        return Err("已有更新任务正在执行，请稍候…".into());
    }

    let (tx, rx) = mpsc::channel::<Result<u16, String>>();
    let dir = data_dir.to_path_buf();
    let spawn = std::thread::Builder::new()
        .name("self-update".into())
        .spawn(move || {
            let _guard = AtomicFlagReset(&SELF_UPDATE_RUNNING);
            crate::fs_utils::app_log(&dir, &format!("正在向自动更新服务下发升级请求: {url}"));
            let agent = ureq::AgentBuilder::new()
                .timeout_connect(Duration::from_secs(5))
                .timeout_read(Duration::from_secs(120))
                .timeout_write(Duration::from_secs(10))
                .build();
            let res = match agent
                .post(&url)
                .set("Authorization", &format!("Bearer {token}"))
                .call()
            {
                Ok(r) => {
                    let status = r.status();
                    crate::fs_utils::app_log(&dir, &format!("自动更新服务响应: HTTP {status}"));
                    Ok(status)
                }
                Err(ureq::Error::Status(code, _)) => {
                    let msg = if code == 401 || code == 403 {
                        format!("自动更新令牌校验失败（HTTP {code}），请核对 AIWORK_UPDATE_TOKEN")
                    } else {
                        format!("自动更新服务返回异常状态（HTTP {code}）")
                    };
                    crate::fs_utils::app_log(&dir, &msg);
                    Err(msg)
                }
                Err(e) => {
                    let msg = format!(
                        "无法连接自动更新服务（watchtower），请确认已使用 --profile auto-update 启动：{e}"
                    );
                    crate::fs_utils::app_log(&dir, &msg);
                    Err(msg)
                }
            };
            let _ = tx.send(res);
        });

    if let Err(e) = spawn {
        SELF_UPDATE_RUNNING.store(false, Ordering::Release);
        return Err(format!("启动更新线程失败: {e}"));
    }

    // 等待短窗口以即时捕获 DNS/连接拒绝/401 鉴权错误；Watchtower 实际拉镜重启动辄 5–30s 且会停止本容器，超时即视为已成功接单
    match rx.recv_timeout(Duration::from_millis(wait_ms)) {
        Ok(Ok(status)) => Ok(format!("已触发自动更新检查（HTTP {status}），若有新镜像将自动拉取并重启")),
        Ok(Err(err)) => Err(err),
        Err(RecvTimeoutError::Timeout) => {
            Ok("已向自动更新服务下发升级指令，正在拉取最新镜像并重启服务…".into())
        }
        Err(RecvTimeoutError::Disconnected) => Err("更新请求线程异常退出".into()),
    }
}

/// 触发内网 Watchtower HTTP API 立即检查并拉取最新镜像重建本容器（仅管理员调用，URL 与 Token 仅来自服务端环境变量）。
pub fn app_trigger_update(state: &AppState) -> Result<String, String> {
    let (url, token) = self_update_config().ok_or_else(|| {
        "未启用在线自动更新（请在 docker-compose 中配置 AIWORK_UPDATE_TOKEN 并使用 --profile auto-update 启动）"
            .to_string()
    })?;
    trigger_update_url(&state.data_dir, url, token, 2000)
}

#[cfg(test)]
mod update_tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    #[test]
    fn semver_comparison_handles_v_prefix_and_ordering() {
        assert!(is_newer_semver("1.7.7", "v2.0.0"));
        assert!(is_newer_semver("2.0.0", "2.0.1"));
        assert!(is_newer_semver("2.0.9", "2.1.0"));
        assert!(!is_newer_semver("2.0.0", "v2.0.0"));
        assert!(!is_newer_semver("2.1.0", "2.0.9"));
        assert!(!is_newer_semver("2.0.0", "invalid"));
    }

    #[test]
    fn self_update_config_validates_token_and_scheme() {
        assert!(parse_self_update_config(None, None).is_none());
        assert!(parse_self_update_config(Some("   "), None).is_none());
        assert!(parse_self_update_config(Some("tok"), Some("ftp://bad")).is_none());
        assert_eq!(
            parse_self_update_config(Some("tok"), None),
            Some((DEFAULT_UPDATE_WEBHOOK_URL.to_string(), "tok".to_string()))
        );
        assert_eq!(
            parse_self_update_config(Some(" tok "), Some(" http://127.0.0.1:8080/v1/update ")),
            Some(("http://127.0.0.1:8080/v1/update".to_string(), "tok".to_string()))
        );
    }

    #[test]
    fn trigger_update_handles_auth_error_and_success() {
        let dir = std::env::temp_dir().join(format!("qd_upd_test_{}", std::process::id()));
        let _ = std::fs::create_dir_all(dir.join("logs"));

        // 1) 401 unauthorized returns immediate Err
        let l1 = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr1 = l1.local_addr().unwrap();
        let h1 = std::thread::spawn(move || {
            if let Ok((mut s, _)) = l1.accept() {
                let mut buf = [0u8; 512];
                let _ = s.read(&mut buf);
                let _ = s.write_all(b"HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\n\r\n");
            }
        });
        let err = trigger_update_url(&dir, format!("http://{addr1}/v1/update"), "bad".into(), 1500)
            .unwrap_err();
        assert!(err.contains("401"), "unexpected err: {err}");
        let _ = h1.join();

        // 2) 200 OK returns immediate Ok
        let l2 = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr2 = l2.local_addr().unwrap();
        let h2 = std::thread::spawn(move || {
            if let Ok((mut s, _)) = l2.accept() {
                let mut buf = [0u8; 1024];
                let n = s.read(&mut buf).unwrap_or(0);
                let req = String::from_utf8_lossy(&buf[..n]);
                assert!(req.contains("Authorization: Bearer good-tok"));
                let _ = s.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok");
            }
        });
        let ok = trigger_update_url(&dir, format!("http://{addr2}/v1/update"), "good-tok".into(), 1500)
            .unwrap();
        assert!(ok.contains("200"), "unexpected ok: {ok}");
        let _ = h2.join();

        let _ = std::fs::remove_dir_all(&dir);
    }
}
