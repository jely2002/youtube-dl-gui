use crate::SharedConfig;
use include_dir::{include_dir, Dir};
use serde_json::Value;
use std::{collections::HashMap, sync::RwLock};
use tauri::{AppHandle, Manager};

pub const FALLBACK_LOCALE: &str = "en";

static LOCALES_DIR: Dir = include_dir!("./locales");

#[derive(Debug)]
pub struct I18nManager {
  locales: HashMap<String, Value>,
  current_locale: RwLock<String>,
}

impl I18nManager {
  pub fn new(app: &AppHandle) -> Self {
    let locales = load_locales_from_embedded();

    let cfg_handle = app.state::<SharedConfig>();
    let cfg = cfg_handle.load();
    let initial = resolve_locale_from_sources(&locales, Some(cfg.appearance.language.as_str()));

    Self {
      locales,
      current_locale: RwLock::new(initial),
    }
  }

  pub fn set_locale(&self, locale: &str) -> bool {
    let norm = normalize_locale_code(locale);

    let resolved = if self.locales.contains_key(&norm) {
      norm
    } else if let Some(primary) = norm.split('-').next() {
      if self.locales.contains_key(primary) {
        primary.to_string()
      } else {
        return false;
      }
    } else {
      return false;
    };

    let mut guard = self
      .current_locale
      .write()
      .expect("i18n current_locale lock poisoned");

    if *guard == resolved {
      return false;
    }

    *guard = resolved;
    true
  }

  pub fn unset_locale(&self) -> bool {
    let locale = resolve_locale_from_sources(&self.locales, None);
    self.set_locale(&locale)
  }

  pub fn t(&self, key: &str) -> String {
    let locale = self
      .current_locale
      .read()
      .expect("i18n locale lock poisoned")
      .clone();

    self.t_in(&locale, key).unwrap_or_else(|| key.to_string())
  }

  pub fn t_in(&self, locale: &str, key: &str) -> Option<String> {
    if let Some(s) = lookup_str(self.locale_root(locale), key) {
      return Some(s.to_string());
    }

    if locale != FALLBACK_LOCALE {
      if let Some(s) = lookup_str(self.locale_root(FALLBACK_LOCALE), key) {
        return Some(s.to_string());
      }
    }

    None
  }

  pub fn t_with(&self, key: &str, params: Option<&HashMap<String, String>>) -> String {
    let locale = self
      .current_locale
      .read()
      .expect("i18n locale lock poisoned")
      .clone();
    let raw = self.t_in(&locale, key).unwrap_or_else(|| key.to_string());

    let mut s = if raw.contains('|') {
      if let Some(count) = params
        .and_then(|p| p.get("n"))
        .and_then(|v| v.trim().parse::<i64>().ok())
      {
        select_plural_variant(&raw, count, &locale)
      } else {
        raw
      }
    } else {
      raw
    };

    if let Some(params) = params {
      for (k, v) in params {
        let needle = format!("{{{k}}}");
        s = s.replace(&needle, v);
      }
    }

    s
  }

  fn locale_root(&self, locale: &str) -> &Value {
    self.locales.get(locale).unwrap_or_else(|| {
      self
        .locales
        .get(FALLBACK_LOCALE)
        .expect("fallback must exist")
    })
  }
}

fn load_locales_from_embedded() -> HashMap<String, Value> {
  let mut out = HashMap::<String, Value>::new();

  for file in LOCALES_DIR.files() {
    let path = file.path();
    if path.extension().and_then(|s| s.to_str()) != Some("json") {
      continue;
    }

    let locale_code = match path.file_stem().and_then(|s| s.to_str()) {
      Some(stem) if !stem.is_empty() => stem.to_string(),
      _ => continue,
    };

    let json: Value = serde_json::from_slice(file.contents()).unwrap_or_else(|err| {
      panic!(
        "Failed to parse locale JSON for '{locale_code}' ({}): {err}",
        path.display()
      )
    });

    out.insert(locale_code, json);
  }

  if !out.contains_key(FALLBACK_LOCALE) {
    panic!("Missing fallback locale '{FALLBACK_LOCALE}' in embedded locales folder.");
  }

  out
}

fn lookup_str<'a>(root: &'a Value, key: &str) -> Option<&'a str> {
  let mut cur = root;
  for part in key.split('.') {
    cur = cur.get(part)?;
  }
  cur.as_str()
}

pub fn normalize_locale_code(input: &str) -> String {
  let s = input.trim().replace('_', "-");
  if s.is_empty() {
    return FALLBACK_LOCALE.to_string();
  }

  let mut parts: Vec<String> = s.split('-').map(|p| p.to_string()).collect();
  parts[0] = parts[0].to_lowercase();

  if parts.len() >= 2 && parts[1].len() == 2 {
    parts[1] = parts[1].to_uppercase();
  }

  parts.join("-")
}

fn resolve_locale_from_sources(
  locales: &HashMap<String, Value>,
  config_locale: Option<&str>,
) -> String {
  if let Some(raw) = config_locale {
    let raw = raw.trim();
    if !raw.is_empty() {
      let norm = normalize_locale_code(raw);

      if locales.contains_key(&norm) {
        return norm;
      }
      if let Some(primary) = norm.split('-').next() {
        if locales.contains_key(primary) {
          return primary.to_string();
        }
      }
    }
  }

  if let Some(sys) = sys_locale::get_locale() {
    let norm = normalize_locale_code(&sys);

    if locales.contains_key(&norm) {
      return norm;
    }
    if let Some(primary) = norm.split('-').next() {
      if locales.contains_key(primary) {
        return primary.to_string();
      }
    }
  }

  FALLBACK_LOCALE.to_string()
}

fn select_plural_variant(raw: &str, count: i64, locale: &str) -> String {
  if !raw.contains('|') {
    return raw.to_string();
  }

  let parts: Vec<&str> = raw
    .split('|')
    .map(|p| p.trim())
    .filter(|p| !p.is_empty())
    .collect();

  if locale == "uk" && parts.len() >= 3 {
    let n = count.unsigned_abs();
    let index = if parts.len() == 4 && n == 0 {
      0
    } else {
      let offset = usize::from(parts.len() == 4);
      let last_two = n % 100;
      let last_one = n % 10;
      let category = if last_one == 1 && last_two != 11 {
        0
      } else if (2..=4).contains(&last_one) && !(12..=14).contains(&last_two) {
        1
      } else {
        2
      };
      category + offset
    };
    return parts.get(index).unwrap_or(&parts[parts.len() - 1]).to_string();
  }

  match parts.len() {
    0 => raw.to_string(),
    1 => parts[0].to_string(),

    2 => {
      if count == 1 {
        parts[0].to_string()
      } else {
        parts[1].to_string()
      }
    }

    3 => {
      if count == 0 {
        parts[0].to_string()
      } else if count == 1 {
        parts[1].to_string()
      } else {
        parts[2].to_string()
      }
    }

    _ => {
      if count == 0 {
        parts[0].to_string()
      } else if count == 1 {
        parts[1].to_string()
      } else {
        parts[parts.len() - 1].to_string()
      }
    }
  }
}


#[cfg(test)]
mod tests {
  use super::select_plural_variant;

  #[test]
  fn ukrainian_plural_categories_are_selected_correctly() {
    let forms = "один | кілька | багато";
    for n in [1, 21, 101] {
      assert_eq!(select_plural_variant(forms, n, "uk"), "один");
    }
    for n in [2, 3, 4, 22, 34, 104] {
      assert_eq!(select_plural_variant(forms, n, "uk"), "кілька");
    }
    for n in [0, 5, 11, 12, 14, 20, 25, 111] {
      assert_eq!(select_plural_variant(forms, n, "uk"), "багато");
    }
  }

  #[test]
  fn ukrainian_fourth_form_can_handle_zero() {
    assert_eq!(select_plural_variant("нуль | один | кілька | багато", 0, "uk"), "нуль");
    assert_eq!(select_plural_variant("нуль | один | кілька | багато", 1, "uk"), "один");
    assert_eq!(select_plural_variant("нуль | один | кілька | багато", 3, "uk"), "кілька");
    assert_eq!(select_plural_variant("нуль | один | кілька | багато", 9, "uk"), "багато");
  }

  #[test]
  fn non_ukrainian_plural_selection_remains_unchanged() {
    assert_eq!(select_plural_variant("one | many", 1, "en"), "one");
    assert_eq!(select_plural_variant("one | many", 3, "en"), "many");
  }
}
