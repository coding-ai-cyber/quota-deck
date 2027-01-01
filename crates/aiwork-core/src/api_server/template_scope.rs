//! Apply scoped rules to the original OpenAI roles before merging or flattening.
use super::wb_payload::{
    default_template_map, merged_template_rules, TemplateMapFile, TemplateRule,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::{Mutex, OnceLock};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Scope {
    #[default]
    All,
    Instructions,
    System,
    Developer,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    #[default]
    All,
    Buddy,
    Trae,
    Qoder,
}

impl Platform {
    fn matches(self, pool: &str) -> bool {
        matches!(
            (self, pool),
            (Self::All, _) | (Self::Buddy, "buddy") | (Self::Trae, "trae") | (Self::Qoder, "qoder")
        )
    }
}

// The domestic Buddy adapter alone needs the DSH path notation expanded.
fn file_reference() -> TemplateRule {
    TemplateRule {
        from: "Tokens prefixed with @ are paths the user explicitly referenced.".into(),
        to: Some(
            "Tokens prefixed with an at-sign are paths the user explicitly referenced.".into(),
        ),
        platform: Platform::Buddy,
        scope: Scope::Instructions,
    }
}

pub fn visible_rules(file: &TemplateMapFile, intl: bool) -> Vec<TemplateRule> {
    let mut rules = file.templates.clone();
    if rules.is_empty() {
        rules = default_template_map()
            .into_iter()
            .map(|(from, to)| TemplateRule {
                from,
                to: Some(to),
                platform: Platform::All,
                scope: Scope::All,
            })
            .collect();
    }
    let dsh = file_reference();
    if !intl && !rules.iter().any(|r| r.from == dsh.from) {
        rules.push(dsh);
    }
    rules
}

#[derive(Clone)]
pub struct RuleSet {
    legacy: Vec<(String, String)>,
    instructions: Vec<TemplateRule>,
}

impl RuleSet {
    pub fn new(pool: &str, mut file: TemplateMapFile) -> Self {
        let dsh = file_reference();
        if pool == "buddy" && !file.templates.iter().any(|r| r.from == dsh.from) {
            file.templates.push(dsh);
        }
        let mut instructions = vec![];
        let mut overrides = vec![];
        for rule in file.templates {
            if rule.from.is_empty() {
                continue;
            }
            // A narrowed override must also remove its unrestricted built-in counterpart.
            if !rule.platform.matches(pool) || rule.to.is_none() {
                overrides.push((rule.from, None));
            } else if rule.scope == Scope::All {
                overrides.push((rule.from, rule.to));
            } else {
                overrides.push((rule.from.clone(), None));
                instructions.push(rule);
            }
        }
        Self {
            legacy: merged_template_rules(Some(overrides)),
            instructions,
        }
    }
}

pub trait TemplateSource {
    fn legacy(&self) -> &[(String, String)];
    fn apply_instructions(&self, _body: &mut Value, _seed: u64) {}
}

// Existing callers with an explicit list retain their original all-fields semantics.
impl<T: AsRef<[(String, String)]> + ?Sized> TemplateSource for T {
    fn legacy(&self) -> &[(String, String)] {
        self.as_ref()
    }
}

impl TemplateSource for RuleSet {
    fn legacy(&self) -> &[(String, String)] {
        &self.legacy
    }

    fn apply_instructions(&self, body: &mut Value, seed: u64) {
        if self.instructions.is_empty() {
            return;
        }
        let Some(messages) = body.get_mut("messages").and_then(Value::as_array_mut) else {
            return;
        };
        for msg in messages {
            let role = match msg.get("role").and_then(Value::as_str) {
                Some(r) if r.eq_ignore_ascii_case("system") => Scope::System,
                Some(r) if r.eq_ignore_ascii_case("developer") => Scope::Developer,
                _ => continue,
            };
            let apply = |text: &mut String| {
                for r in &self.instructions {
                    if r.scope != Scope::Instructions && r.scope != role {
                        continue;
                    }
                    let Some(to) = r.to.as_deref() else { continue };
                    if text.contains(&r.from) {
                        *text = text.replace(
                            &r.from,
                            super::wb_payload::pick_candidate(&r.from, to, seed),
                        );
                        track(&r.from, to);
                    }
                }
            };
            match msg.get_mut("content") {
                Some(Value::String(text)) => apply(text),
                Some(Value::Array(parts)) => {
                    for part in parts {
                        if part.get("type").and_then(Value::as_str) == Some("text") {
                            if let Some(Value::String(text)) = part.get_mut("text") {
                                apply(text);
                            }
                        }
                    }
                }
                _ => {}
            }
        }
    }
}

// Process-local, bounded, no request content. Count once per matching text field per conversion.
#[derive(Default, Clone, Copy, Serialize)]
pub struct Hit {
    count: u64,
    last_at: i64,
}

fn key(from: &str, to: &str) -> u64 {
    let mut hash = DefaultHasher::new();
    (from, to).hash(&mut hash);
    hash.finish()
}

fn counters() -> &'static Mutex<HashMap<u64, Hit>> {
    static HITS: OnceLock<Mutex<HashMap<u64, Hit>>> = OnceLock::new();
    HITS.get_or_init(Default::default)
}

pub fn track(from: &str, to: &str) {
    let mut hits = counters().lock().unwrap_or_else(|e| e.into_inner());
    let id = key(from, to);
    if hits.len() >= 1024 && !hits.contains_key(&id) {
        if let Some(oldest) = hits.iter().min_by_key(|(_, v)| v.last_at).map(|(k, _)| *k) {
            hits.remove(&oldest);
        }
    }
    let hit = hits.entry(id).or_default();
    hit.count += 1;
    hit.last_at = chrono::Utc::now().timestamp();
}

pub fn stats(rules: &[TemplateRule]) -> Vec<Hit> {
    let hits = counters().lock().unwrap_or_else(|e| e.into_inner());
    rules
        .iter()
        .map(|r| {
            r.to.as_ref()
                .and_then(|to| hits.get(&key(&r.from, to)))
                .copied()
                .unwrap_or_default()
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn scoped_overrides_do_not_leak_to_other_roles_or_pools() {
        let file: TemplateMapFile = serde_json::from_value(json!({"templates":[
            {"from":"scope-test-A","to":"xyz","platform":"qoder","scope":"developer"},
            {"from":"DeepSeek Harness","to":"only-system","scope":"system","platform":"trae"},
            {"from":file_reference().from,"to":null}
        ]}))
        .unwrap();
        let body = json!({"messages":[
            {"role":"system","content":"scope-test-A"},
            {"role":"developer","content":[{"type":"text","text":"scope-test-A"}]},
            {"role":"user","content":"scope-test-A"},
            {"role":"system","content":file_reference().from}
        ]});
        let rules = RuleSet::new("qoder", file.clone());
        assert!(!rules.legacy().iter().any(|(f, _)| f == "DeepSeek Harness"));
        let out = super::super::payload::sanitize_openai_body(&body, &rules, 0, false);
        assert_eq!(out["messages"][1]["content"][0]["text"], "xyz");
        assert_eq!(out["messages"][0], body["messages"][0]);
        assert_eq!(out["messages"][2], body["messages"][2]);
        let hit = stats(&file.templates)[0];
        assert_eq!(hit.count, 1);
        assert!(hit.last_at > 0);
        let mut wb = body.clone();
        RuleSet::new("buddy", file).apply_instructions(&mut wb, 0);
        assert_eq!(body, wb);
    }
}
