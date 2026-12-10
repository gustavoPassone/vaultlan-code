use super::*;

#[test]
fn validates_http_links_without_credentials() {
    for value in [
        "http://example.com",
        "https://example.org/a?q=b",
        "https://127.0.0.1:443",
    ] {
        assert!(checked_url(value).is_ok());
    }
    for value in [
        "file:///c:/a",
        "javascript:alert(1)",
        "cmd://shell",
        "data:text/html,a",
        "https:example.com",
        "https:///example.com",
        "https://account@example.com",
        "https://bad host",
    ] {
        assert_eq!(checked_url(value), Err(CommandError::InvalidLink));
    }
}

#[test]
fn clipboard_digest_covers_utf8_bytes() {
    assert_eq!(
        digest("hello"),
        "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    );
    assert!(valid_clip(&"é".repeat(MAX_CLIPBOARD / 2)));
    assert!(!valid_clip(&"é".repeat(MAX_CLIPBOARD / 2 + 1)));
    assert!(!valid_clip("secret\0extra"));
}

#[test]
fn flood_allows_three_each_app() {
    let note = |package: &str| NotificationPost {
        notif_id: "id".into(),
        app_package: package.into(),
        app_name: package.into(),
        title: "title".into(),
        body: "message".into(),
        is_silent: false,
        can_reply: false,
    };
    let now = Instant::now();
    let mut data = Data::default();
    for _ in 0..3 {
        assert!(data.track(&note("one"), now));
    }
    assert!(!data.track(&note("one"), now));
    assert!(!data.track(&note("one"), now));
    assert!(data.track(&note("two"), now));
    assert_eq!(data.flood["one"].count, 5);
    assert_eq!(data.flood["one"].deadline, now + FLOOD_WINDOW);
}
