use super::*;

fn sample_notice(
    notif_id: &str,
    app_package: &str,
    app_name: &str,
    title: &str,
    body: &str,
) -> NotificationPost {
    NotificationPost {
        notif_id: notif_id.into(),
        message_id: None,
        conversation_key: None,
        is_messaging: false,
        app_package: app_package.into(),
        app_name: app_name.into(),
        title: title.into(),
        body: body.into(),
        messages: Vec::new(),
        app_icon_base64: None,
        app_icon_mime: None,
        thumbnail_base64: None,
        thumbnail_mime: None,
        is_silent: false,
        can_reply: false,
    }
}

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
    let note = |package: &str| sample_notice("id", package, package, "title", "message");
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
    let mut first = sample_notice("wa-davi", "com.whatsapp", "WhatsApp", "DAVI", "mando sim");
    first.message_id = Some("m1".into());
    first.conversation_key = Some("msg:wa-davi::davi".into());
    first.is_messaging = true;
    first.can_reply = true;
    first.messages = vec![ChatMessage {
        sender: "DAVI".into(),
        text: "mando sim".into(),
        ts: 1_765_210_000_000,
    }];
    first.app_icon_base64 = Some("UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=".into());
    first.app_icon_mime = Some("image/webp".into());

    let popup1 = data.merge_notification(first.clone(), 1_765_210_000_100);
    assert!(popup1.is_some());
    assert!(data.app_icons.contains_key("com.whatsapp"));

    // Exact duplicate must not add another message or trigger a popup
    let popup_dup = data.merge_notification(first, 1_765_210_000_500);
    assert!(popup_dup.is_none());
    assert_eq!(data.history.len(), 1);
    assert_eq!(data.history[0].messages.len(), 1);

    // Second message in same chat appends chronologically without erasing first
    let mut second = sample_notice("wa-davi", "com.whatsapp", "WhatsApp", "DAVI", "chego as 18h");
    second.message_id = Some("m2".into());
    second.conversation_key = Some("msg:wa-davi::davi".into());
    second.is_messaging = true;
    second.can_reply = true;
    second.messages = vec![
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
    ];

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
fn separates_contacts_groups_and_general_alerts_by_conversation_key() {
    let mut data = Data::default();

    // Two distinct WhatsApp contacts even if notif_id were reused
    let mut valentina = sample_notice("wa-shared", "com.whatsapp", "WhatsApp", "Valentina", "Oi");
    valentina.conversation_key = Some("msg:k1::valentina".into());
    valentina.is_messaging = true;
    valentina.can_reply = true;

    let mut davi = sample_notice("wa-shared", "com.whatsapp", "WhatsApp", "DAVI", "Tudo certo");
    davi.conversation_key = Some("msg:k1::davi".into());
    davi.is_messaging = true;
    davi.can_reply = true;

    data.merge_notification(valentina, 1_000);
    data.merge_notification(davi, 2_000);
    assert_eq!(data.history.len(), 2);
    assert_eq!(data.history[0].title, "DAVI");
    assert_eq!(data.history[1].title, "Valentina");

    // Two distinct general alerts from the same app with the exact same title stay separate
    let mut ml_one = sample_notice(
        "ml-1",
        "com.mercadolibre",
        "Mercado Livre",
        "Mercado Livre",
        "Seu pedido chegou",
    );
    ml_one.conversation_key = Some("alert:aaa111".into());

    let mut ml_two = sample_notice(
        "ml-2",
        "com.mercadolibre",
        "Mercado Livre",
        "Mercado Livre",
        "Oferta relampago 30% OFF",
    );
    ml_two.conversation_key = Some("alert:bbb222".into());

    data.merge_notification(ml_one, 3_000);
    data.merge_notification(ml_two, 4_000);
    assert_eq!(data.history.len(), 4);
    assert!(!data.history[0].is_messaging);
    assert!(!data.history[1].is_messaging);
    assert_eq!(data.history[0].body, "Oferta relampago 30% OFF");
    assert_eq!(data.history[1].body, "Seu pedido chegou");
}

#[test]
fn preserves_thumbnail_and_appends_optimistic_self_reply() {
    let mut data = Data::default();
    let mut notice = sample_notice(
        "wa-val",
        "com.whatsapp",
        "WhatsApp",
        "Valentina",
        "Vamos sair?",
    );
    notice.conversation_key = Some("msg:val::valentina".into());
    notice.is_messaging = true;
    notice.can_reply = true;
    notice.thumbnail_base64 = Some("UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=".into());
    notice.thumbnail_mime = Some("image/webp".into());

    data.merge_notification(notice, 10_000);
    assert_eq!(
        data.history[0].thumbnail.as_deref(),
        Some("data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=")
    );

    assert!(data.append_self_reply("wa-val", "Bora sim!", 12_000));
    assert_eq!(data.history[0].messages.len(), 2);
    assert!(data.history[0].messages[1].from_self);
    assert_eq!(data.history[0].messages[1].text, "Bora sim!");
    assert_eq!(data.history[0].body, "Bora sim!");

    // If Android echoes our own reply within 10s in MessagingStyle, deduplicate without duplicating bubble
    let mut echo = sample_notice(
        "wa-val",
        "com.whatsapp",
        "WhatsApp",
        "Valentina",
        "Bora sim!",
    );
    echo.conversation_key = Some("msg:val::valentina".into());
    echo.is_messaging = true;
    echo.can_reply = true;
    echo.messages = vec![ChatMessage {
        sender: "Eu".into(),
        text: "Bora sim!".into(),
        ts: 13_500,
    }];
    let popup = data.merge_notification(echo, 13_500);
    assert!(popup.is_none());
    assert_eq!(data.history[0].messages.len(), 2);
    assert!(data.history[0].messages[1].from_self);
    // Thumbnail must remain preserved when update omits thumbnailBase64
    assert!(data.history[0].thumbnail.is_some());
}

#[test]
fn rejects_invalid_or_oversized_thumbnail_base64() {
    assert!(sanitize_image_data_uri(Some("not valid!@#"), Some("image/webp"), 1024).is_none());
    assert!(sanitize_image_data_uri(Some(&"A".repeat(MAX_THUMBNAIL_B64_LEN + 1)), Some("image/webp"), MAX_THUMBNAIL_B64_LEN).is_none());
    assert!(sanitize_image_data_uri(Some("ABCD"), Some("image/png"), 1024) == Some("data:image/png;base64,ABCD".into()));
}

#[test]
fn caps_conversation_history_at_thirty_messages() {
    let mut data = Data::default();
    for idx in 0..35_u64 {
        let mut notice = sample_notice("chat-1", "com.whatsapp", "WhatsApp", "Grupo", &format!("msg {idx}"));
        notice.conversation_key = Some("msg:chat-1::grupo".into());
        notice.is_messaging = true;
        notice.can_reply = true;
        notice.messages = vec![ChatMessage {
            sender: "Ana".into(),
            text: format!("msg {idx}"),
            ts: 1_765_210_000_000 + idx * 5_000,
        }];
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
