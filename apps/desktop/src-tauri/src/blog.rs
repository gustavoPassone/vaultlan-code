use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use time::{OffsetDateTime, format_description::well_known::Rfc3339};
use tokio::sync::{Mutex, OnceCell};

use crate::{
    lan::storage,
    tray::{Locale, TrayMenu},
};

const ENDPOINT: &str = "https://vaultlan.com/api/feed.json";
const DAY: u64 = 24 * 60 * 60;
const LIMIT: usize = 256 * 1024;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Post {
    id: String,
    title: String,
    excerpt: String,
    category: String,
    published_at: String,
    url: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Feed {
    updated_at: String,
    latest_post_id: Option<String>,
    posts: Vec<Post>,
}

impl Feed {
    fn parse(bytes: &[u8]) -> Option<Self> {
        let mut feed: Self = serde_json::from_slice(bytes).ok()?;
        if !feed.valid() {
            return None;
        }
        feed.posts.sort_by_cached_key(|post| {
            std::cmp::Reverse(OffsetDateTime::parse(&post.published_at, &Rfc3339).ok())
        });
        Some(feed)
    }

    fn valid(&self) -> bool {
        OffsetDateTime::parse(&self.updated_at, &Rfc3339).is_ok()
            && self.posts.len() <= 100
            && self
                .latest_post_id
                .as_ref()
                .map_or(self.posts.is_empty(), |id| {
                    self.posts.iter().any(|post| &post.id == id)
                })
            && self.posts.iter().all(|post| {
                !post.id.trim().is_empty()
                    && post.id.len() <= 160
                    && !post.title.trim().is_empty()
                    && post.title.len() <= 400
                    && post.excerpt.len() <= 2_000
                    && post.category.len() <= 120
                    && site_url(&post.url).is_some()
                    && OffsetDateTime::parse(&post.published_at, &Rfc3339).is_ok()
            })
            && self
                .posts
                .iter()
                .map(|post| &post.id)
                .collect::<std::collections::HashSet<_>>()
                .len()
                == self.posts.len()
    }
}

fn site_url(raw: &str) -> Option<Url> {
    if raw.len() > 2_048 || raw.contains('\\') || raw.chars().any(char::is_control) {
        return None;
    }
    let (scheme, remainder) = raw.split_once("://")?;
    let authority = remainder.split(['/', '?', '#']).next()?;
    if !scheme.eq_ignore_ascii_case("https") || authority.is_empty() || authority.contains('@') {
        return None;
    }
    let url = Url::parse(raw).ok()?;
    (url.scheme() == "https"
        && url.host_str() == Some("vaultlan.com")
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none())
    .then_some(url)
}

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct Issue {
    feed: Option<Feed>,
    last_seen_post_id: Option<String>,
    offline: bool,
}

impl Issue {
    fn refresh(&mut self, result: Option<Feed>) -> Option<String> {
        self.offline = result.is_none();
        let feed = result?;
        let previous = self
            .feed
            .as_ref()
            .and_then(|feed| feed.latest_post_id.as_ref());
        let announced = feed
            .latest_post_id
            .as_ref()
            .filter(|id| Some(*id) != previous && Some(*id) != self.last_seen_post_id.as_ref())
            .cloned();
        self.feed = Some(feed);
        announced
    }

    fn unread(&self) -> bool {
        self.feed
            .as_ref()
            .and_then(|feed| feed.latest_post_id.as_ref())
            .is_some_and(|id| Some(id) != self.last_seen_post_id.as_ref())
    }

    fn latest(&self) -> Option<&Post> {
        let feed = self.feed.as_ref()?;
        let id = feed.latest_post_id.as_ref()?;
        feed.posts.iter().find(|post| &post.id == id)
    }
}

#[derive(Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct Cache {
    attempted_at: Option<u64>,
    notify: bool,
    issues: BTreeMap<String, Issue>,
}

impl Cache {
    fn due(&self, now: u64) -> bool {
        self.attempted_at
            .is_none_or(|last| now.saturating_sub(last) >= DAY)
    }

    fn view(&self, locale: Locale) -> View {
        let issue = self.issues.get(locale.language());
        let feed = issue.and_then(|issue| issue.feed.clone());
        View {
            offline: issue.map_or(feed.is_none(), |issue| issue.offline),
            unread: issue.is_some_and(Issue::unread),
            notify: self.notify,
            feed,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    feed: Option<Feed>,
    offline: bool,
    unread: bool,
    notify: bool,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(tag = "code", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Error {
    StorageFailed,
    InvalidLink,
    OpenFailed,
    AutostartFailed,
}

pub struct Blog {
    app: AppHandle,
    file: PathBuf,
    cache: Mutex<Cache>,
    initialized: OnceCell<()>,
    refresh: Mutex<()>,
}

impl Blog {
    pub fn new(app: &AppHandle) -> tauri::Result<Self> {
        Ok(Self {
            app: app.clone(),
            file: app.path().app_data_dir()?.join("blog_feed_cache.json"),
            cache: Mutex::default(),
            initialized: OnceCell::new(),
            refresh: Mutex::default(),
        })
    }

    pub async fn load(&self) {
        self.initialized
            .get_or_init(|| async {
                *self.cache.lock().await = read_cache(&self.file).await;
            })
            .await;
    }

    async fn save(&self, cache: &Cache) -> Result<(), Error> {
        let parent = self.file.parent().ok_or(Error::StorageFailed)?;
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|_| Error::StorageFailed)?;
        storage::write_json(&self.file, cache)
            .await
            .map_err(|_| Error::StorageFailed)
    }

    pub async fn sync_tray(&self) {
        self.load().await;
        if let Some(tray) = self.app.try_state::<TrayMenu>()
            && let Some(locale) = tray.locale()
        {
            let title = self
                .cache
                .lock()
                .await
                .issues
                .get(locale.language())
                .and_then(Issue::latest)
                .map(|post| post.title.clone());
            tray.set_article(locale, title.as_deref());
        }
    }

    pub async fn open_latest(&self, locale: Locale) -> Result<(), Error> {
        self.load().await;
        let url = self
            .cache
            .lock()
            .await
            .issues
            .get(locale.language())
            .and_then(Issue::latest)
            .map(|post| post.url.clone())
            .ok_or(Error::InvalidLink)?;
        open_site(self.app.clone(), url)
    }
}

async fn read_cache(path: &Path) -> Cache {
    let parsed = async {
        let metadata = tokio::fs::metadata(path).await.ok()?;
        if metadata.len() > (LIMIT * 4) as u64 {
            return None;
        }
        let bytes = tokio::fs::read(path).await.ok()?;
        serde_json::from_slice::<Cache>(&bytes).ok()
    }
    .await;
    let mut cache = parsed.unwrap_or_default();
    for issue in cache.issues.values_mut() {
        if issue.feed.as_ref().is_some_and(|feed| !feed.valid()) {
            issue.feed = None;
            issue.offline = true;
        }
    }
    cache
}

fn endpoint(locale: Locale) -> Option<Url> {
    let mut base = Url::parse(ENDPOINT).ok()?;
    #[cfg(debug_assertions)]
    if let Some(local) = std::env::var("VAULTLAN_DEV_FEED_URL")
        .ok()
        .and_then(|raw| Url::parse(&raw).ok())
        .filter(|url| {
            matches!(url.scheme(), "http" | "https")
                && matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"))
                && url.username().is_empty()
                && url.password().is_none()
        })
    {
        base = local;
    }
    base.set_query(None);
    base.set_fragment(None);
    base.query_pairs_mut()
        .append_pair("lang", locale.language());
    Some(base)
}

async fn fetch(locale: Locale) -> Option<Feed> {
    let client = Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .retry(reqwest::retry::never())
        .timeout(Duration::from_secs(8))
        .build()
        .ok()?;
    let mut response = client
        .get(endpoint(locale)?)
        .header(reqwest::header::ACCEPT, "application/json")
        .send()
        .await
        .ok()?;
    if !response.status().is_success()
        || response
            .content_length()
            .is_some_and(|size| size > LIMIT as u64)
    {
        return None;
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.ok()? {
        if bytes.len().saturating_add(chunk.len()) > LIMIT {
            return None;
        }
        bytes.extend_from_slice(&chunk);
    }
    Feed::parse(&bytes)
}

#[tauri::command]
pub async fn blog_state(blog: State<'_, Blog>, locale: Locale) -> Result<View, Error> {
    blog.load().await;
    Ok(blog.cache.lock().await.view(locale))
}

#[tauri::command]
pub async fn blog_refresh(
    blog: State<'_, Blog>,
    locale: Locale,
    manual: bool,
    reading: bool,
) -> Result<View, Error> {
    blog.load().await;
    let _refresh = blog.refresh.lock().await;
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    {
        let mut cache = blog.cache.lock().await;
        if !manual && !cache.due(now) {
            return Ok(cache.view(locale));
        }
        let prior = cache.attempted_at;
        cache.attempted_at = Some(now);
        if let Err(error) = blog.save(&cache).await {
            cache.attempted_at = prior;
            return Err(error);
        }
    }
    let feed = fetch(locale).await;
    let (view, notice) = {
        let mut cache = blog.cache.lock().await;
        let notify = cache.notify;
        let language = locale.language();
        let previous = cache.issues.get(language).cloned();
        let issue = cache.issues.entry(language.into()).or_default();
        let announced = issue.refresh(feed);
        let notice = if notify && !reading && announced.is_some() {
            issue.latest().map(|post| post.title.clone())
        } else {
            None
        };
        if let Err(error) = blog.save(&cache).await {
            if let Some(previous) = previous {
                cache.issues.insert(language.into(), previous);
            } else {
                cache.issues.remove(language);
            }
            return Err(error);
        }
        (cache.view(locale), notice)
    };
    blog.sync_tray().await;
    if let Some(body) = notice
        && let Some(label) = blog
            .app
            .try_state::<TrayMenu>()
            .and_then(|tray| tray.blog_notice())
    {
        let app = blog.app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let _ = app.notification().builder().title(label).body(body).show();
        });
    }
    Ok(view)
}

#[tauri::command]
pub async fn blog_read(
    blog: State<'_, Blog>,
    locale: Locale,
    post_id: String,
) -> Result<View, Error> {
    blog.load().await;
    let mut cache = blog.cache.lock().await;
    if let Some(issue) = cache.issues.get_mut(locale.language())
        && issue.latest().is_some_and(|post| post.id == post_id)
        && issue.unread()
    {
        let previous = issue.last_seen_post_id.replace(post_id);
        if let Err(error) = blog.save(&cache).await {
            if let Some(issue) = cache.issues.get_mut(locale.language()) {
                issue.last_seen_post_id = previous;
            }
            return Err(error);
        }
    }
    Ok(cache.view(locale))
}

#[tauri::command]
pub async fn blog_notify(
    blog: State<'_, Blog>,
    locale: Locale,
    enabled: bool,
) -> Result<View, Error> {
    blog.load().await;
    let mut cache = blog.cache.lock().await;
    let previous = std::mem::replace(&mut cache.notify, enabled);
    if let Err(error) = blog.save(&cache).await {
        cache.notify = previous;
        return Err(error);
    }
    Ok(cache.view(locale))
}

#[tauri::command]
pub fn open_site(app: AppHandle, url: String) -> Result<(), Error> {
    let url = site_url(&url).ok_or(Error::InvalidLink)?;
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|_| Error::OpenFailed)
}

#[tauri::command]
pub fn autostart_status(app: AppHandle) -> Result<bool, Error> {
    use tauri_plugin_autostart::ManagerExt;
    app.autolaunch()
        .is_enabled()
        .map_err(|_| Error::AutostartFailed)
}

#[tauri::command]
pub fn autostart_set(app: AppHandle, enabled: bool) -> Result<bool, Error> {
    use tauri_plugin_autostart::ManagerExt;
    let manager = app.autolaunch();
    if enabled {
        manager.enable()
    } else {
        manager.disable()
    }
    .map_err(|_| Error::AutostartFailed)?;
    manager.is_enabled().map_err(|_| Error::AutostartFailed)
}

#[cfg(test)]
mod tests {
    use super::*;

    const VALID: &[u8] = br#"{"updatedAt":"2026-12-08T17:00:00Z","latestPostId":"wifi","posts":[{"id":"wifi","title":"Editorial fixture","excerpt":"Fixture for tests","category":"Security","publishedAt":"2026-12-08T12:00:00Z","url":"https://vaultlan.com/en/blog/wifi","coverUrl":"https://cdn.vaultlan.com/posts/wifi.webp"}]}"#;

    #[test]
    fn parses_feed_and_requires_a_valid_latest_post() {
        let latest = Feed::parse(VALID).and_then(|feed| feed.latest_post_id);
        assert_eq!(latest.as_deref(), Some("wifi"));
        assert!(
            Feed::parse(
                br#"{"updatedAt":"2026-12-08T17:00:00Z","latestPostId":"missing","posts":[]}"#
            )
            .is_none()
        );
        assert!(
            Feed::parse(br#"{"updatedAt":"2026-12-08T17:00:00Z","latestPostId":null,"posts":[]}"#)
                .is_some()
        );
    }

    #[test]
    fn tracks_unread_ids_and_keeps_the_last_valid_feed_offline() {
        let mut issue = Issue::default();
        assert_eq!(issue.refresh(Feed::parse(VALID)).as_deref(), Some("wifi"));
        assert!(issue.unread());
        issue.last_seen_post_id = Some("wifi".into());
        assert!(!issue.unread());
        assert!(issue.refresh(None).is_none());
        assert!(issue.offline);
        assert_eq!(issue.latest().map(|post| post.id.as_str()), Some("wifi"));
        assert!(!issue.unread());
    }

    #[tokio::test]
    async fn offline_cache_survives_restart() -> Result<(), Box<dyn std::error::Error>> {
        let folder = tempfile::tempdir()?;
        let file = folder.path().join("blog_feed_cache.json");
        let mut issue = Issue::default();
        issue.refresh(Feed::parse(VALID));
        issue.last_seen_post_id = Some("wifi".into());
        issue.refresh(None);
        let cache = Cache {
            attempted_at: Some(100),
            issues: BTreeMap::from([("en".into(), issue)]),
            ..Default::default()
        };
        storage::write_json(&file, &cache).await?;
        let restored = read_cache(&file).await;
        let view = restored.view(Locale::English);
        assert!(view.offline);
        assert!(!view.unread);
        assert_eq!(
            view.feed.and_then(|feed| feed.latest_post_id).as_deref(),
            Some("wifi")
        );
        assert!(restored.view(Locale::Spanish).feed.is_none());
        assert!(!restored.due(101));
        Ok(())
    }

    #[test]
    fn limits_automatic_attempts_and_validates_site_links() {
        let cache = Cache {
            attempted_at: Some(100),
            ..Default::default()
        };
        assert!(!cache.due(DAY + 99));
        assert!(cache.due(DAY + 100));
        assert!(site_url("https://vaultlan.com/es/blog/post").is_some());
        for invalid in [
            "http://vaultlan.com/",
            "https://vaultlan.com.evil.test/",
            "https://user@vaultlan.com/",
            "https://vaultlan.com:9999/",
            "https://evil.test/vaultlan.com",
        ] {
            assert!(site_url(invalid).is_none(), "{invalid}");
        }
    }
}
