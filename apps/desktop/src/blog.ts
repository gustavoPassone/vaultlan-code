import { invoke, isTauri } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

export type FeedLocale = "en" | "pt-BR" | "es";
export function siteLanguage(locale: FeedLocale) { return locale === "pt-BR" ? "pt" : locale; }

interface Post {
  id: string;
  title: string;
  excerpt: string;
  category: string;
  publishedAt: string;
  url: string;
}

interface Snapshot {
  feed: { latestPostId: string | null; posts: Post[] } | null;
  offline: boolean;
  unread: boolean;
  notify: boolean;
}

const EMPTY: Snapshot = { feed: null, offline: true, unread: false, notify: false };

export function useBlog(locale: FeedLocale, reading: boolean) {
  const [snapshots, setSnapshots] = useState<Partial<Record<FeedLocale, Snapshot>>>({});
  const [pending, setPending] = useState<Partial<Record<FeedLocale, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<FeedLocale, boolean>>>({});
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const requests = useRef(new Set<FeedLocale>());
  const readingRef = useRef(reading);
  useEffect(() => { readingRef.current = reading; }, [reading]);

  const update = useCallback((selected: FeedLocale, value: Snapshot) => {
    setSnapshots((previous) => ({ ...previous, [selected]: value }));
  }, []);

  const refresh = useCallback(async (manual = false) => {
    if (!isTauri() || requests.current.has(locale)) return;
    requests.current.add(locale);
    setPending((previous) => ({ ...previous, [locale]: true }));
    setErrors((previous) => ({ ...previous, [locale]: false }));
    try {
      if (!manual) update(locale, await invoke<Snapshot>("blog_state", { locale }));
      update(locale, await invoke<Snapshot>("blog_refresh", { locale, manual, reading: readingRef.current }));
    } catch {
      setErrors((previous) => ({ ...previous, [locale]: true }));
    } finally {
      requests.current.delete(locale);
      setPending((previous) => ({ ...previous, [locale]: false }));
    }
  }, [locale, update]);

  useEffect(() => {
    const onFocus = () => { void refresh(); };
    const connectivity = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) onFocus();
    };
    onFocus();
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
    };
  }, [refresh]);

  const snapshot = snapshots[locale] ?? EMPTY;
  const latest = snapshot.feed?.latestPostId;
  useEffect(() => {
    if (!reading || !snapshot.unread || !latest || !isTauri()) return;
    let current = true;
    void invoke<Snapshot>("blog_read", { locale, postId: latest }).then((view) => {
      if (current) update(locale, view);
    }).catch(() => {
      if (current) setErrors((previous) => ({ ...previous, [locale]: true }));
    });
    return () => { current = false; };
  }, [reading, snapshot.unread, latest, locale, update]);

  async function setNotify(enabled: boolean) {
    if (notifyBusy || !isTauri()) return;
    setNotifyBusy(true);
    setErrors((previous) => ({ ...previous, [locale]: false }));
    try {
      const view = await invoke<Snapshot>("blog_notify", { locale, enabled });
      setSnapshots((previous) => ({ ...previous, [locale]: { ...(previous[locale] ?? EMPTY), notify: view.notify } }));
    } catch {
      setErrors((previous) => ({ ...previous, [locale]: true }));
    } finally {
      setNotifyBusy(false);
    }
  }

  return { ...snapshot, offline: snapshot.offline || !online, refresh, setNotify, notifyBusy, busy: pending[locale] ?? isTauri(), failed: errors[locale] ?? false };
}

export type Blog = ReturnType<typeof useBlog>;

