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
        message_id: None,
        app_package: package.into(),
        app_name: package.into(),
        title: "title".into(),
        body: "message".into(),
        messages: Vec::new(),
        app_icon_base64: None,
        app_icon_mime: None,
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

#[test]
fn merges_whatsapp_conversation_history_without_losing_messages() {
    let mut data = Data::default();
    let first = NotificationPost {
        notif_id: "wa-davi".into(),
        message_id: Some("m1".into()),
        app_package: "com.whatsapp".into(),
        app_name: "WhatsApp".into(),
        title: "DAVI".into(),
        body: "mando sim".into(),
        messages: vec![ChatMessage {
            sender: "DAVI".into(),
            text: "mando sim".into(),
            ts: 1_765_210_000_000,
        }],
        app_icon_base64: Some("UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=".into()),
        app_icon_mime: Some("image/webp".into()),
        is_silent: false,
        can_reply: true,
    };
    let popup1 = data.merge_notification(first.clone(), 1_765_210_000_100);
    assert!(popup1.is_some());
    assert!(data.app_icons.contains_key("com.whatsapp"));

    // Exact duplicate must not add another message or trigger a popup
    let popup_dup = data.merge_notification(first, 1_765_210_000_500);
    assert!(popup_dup.is_none());
    assert_eq!(data.history.len(), 1);
    assert_eq!(data.history[0].messages.len(), 1);

    // Second message in same chat appends chronologically without erasing first
    let second = NotificationPost {
        notif_id: "wa-davi".into(),
        message_id: Some("m2".into()),
        app_package: "com.whatsapp".into(),
        app_name: "WhatsApp".into(),
        title: "DAVI".into(),
        body: "chego as 18h".into(),
        messages: vec![
            ChatMessage {
                sender: "DAVI".into(),
                text: "mando sim".into(),
                ts: 1_765_210_000_000,
            },
            ChatMessage {
                sender: "DAVI".into(),
                text: "chego as 18h".into(),
                ts: 1_765_210_005_000,
            },
        ],
        app_icon_base64: None,
        app_icon_mime: None,
        is_silent: false,
        can_reply: true,
    };
    let popup2 = data.merge_notification(second, 1_765_210_005_100);
    assert!(popup2.is_some());
    assert_eq!(data.history.len(), 1);
    assert_eq!(data.history[0].messages.len(), 2);
    assert_eq!(data.history[0].messages[0].text, "mando sim");
    assert_eq!(data.history[0].messages[1].text, "chego as 18h");
    // Session icon stays cached even though second packet omitted appIconBase64
    assert!(data.app_icons.contains_key("com.whatsapp"));
}

#[test]
fn caps_conversation_history_at_thirty_messages() {
    let mut data = Data::default();
    for idx in 0..35_u64 {
        let notice = NotificationPost {
            notif_id: "chat-1".into(),
            message_id: None,
            app_package: "com.whatsapp".into(),
            app_name: "WhatsApp".into(),
            title: "Grupo".into(),
            body: format!("msg {idx}"),
            messages: vec![ChatMessage {
                sender: "Ana".into(),
                text: format!("msg {idx}"),
                ts: 1_765_210_000_000 + idx * 5_000,
            }],
            app_icon_base64: None,
            app_icon_mime: None,
            is_silent: false,
            can_reply: true,
        };
        data.merge_notification(notice, 1_765_210_000_000 + idx * 5_000);
    }
    assert_eq!(data.history[0].messages.len(), MAX_CONVERSATION_MESSAGES);
    assert_eq!(data.history[0].messages.first().map(|m| m.text.as_str()), Some("msg 5"));
    assert_eq!(data.history[0].messages.last().map(|m| m.text.as_str()), Some("msg 34"));
}

#[test]
fn clipboard_history_caps_at_ten_deduplicates_and_excludes_2fa() {
    let mut data = Data::default();
    assert!(!data.record_clipboard("849201", "phone", 100));
    assert!(!data.record_clipboard(" 1234 ", "pc", 101));
    assert!(data.clipboard_history.is_empty());

    for idx in 0..12_u64 {
        assert!(data.record_clipboard(&format!("Snippet number {idx}"), "pc", 200 + idx));
    }
    assert_eq!(data.clipboard_history.len(), 10);
    assert_eq!(data.clipboard_history[0].text, "Snippet number 11");
    assert_eq!(data.clipboard_history[9].text, "Snippet number 2");

    // Re-copying an existing item moves it to front without duplicating
    assert!(data.record_clipboard("Snippet number 5", "phone", 500));
    assert_eq!(data.clipboard_history.len(), 10);
    assert_eq!(data.clipboard_history[0].text, "Snippet number 5");
}
