"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bell, Check, FileUp, Link2, Monitor, Pause, Play, ShieldCheck, Smartphone, Volume2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { CopyButton } from "./copy-button";

const tabs = ["code", "files", "alerts", "media"] as const;
const icons = { code: ShieldCheck, files: FileUp, alerts: Bell, media: Play };
const sampleCode = "849201";

export function Showcase() {
  const t = useTranslations("Demo");
  const [tab, setTab] = useState<(typeof tabs)[number]>("code");
  const [animate, setAnimate] = useState(true);
  const [progress, setProgress] = useState(-1);
  const [reply, setReply] = useState("");
  const [sent, setSent] = useState("");
  const [opened, setOpened] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(55);
  const [slide, setSlide] = useState(1);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const id = useId();
  const reduced = useReducedMotion();

  useEffect(() => () => clearInterval(timer.current), []);
  function transfer() {
    clearInterval(timer.current);
    setProgress(0);
    let next = 0;
    timer.current = setInterval(() => {
      next = Math.min(100, next + 20);
      setProgress(next);
      if (next === 100) clearInterval(timer.current);
    }, 170);
  }
  function rotateTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const target = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 :
      direction ? (index + direction + tabs.length) % tabs.length : -1;
    if (target < 0) return;
    event.preventDefault();
    setAnimate(false);
    setTab(tabs[target]);
    document.getElementById(id + "-" + tabs[target])?.focus();
  }
  function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reply.trim()) { setSent(reply.trim()); setReply(""); }
  }
  function point(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setPointer({
      x: Math.max(-box.width / 2 + 8, Math.min(box.width / 2 - 8, event.clientX - box.left - box.width / 2)),
      y: Math.max(-box.height / 2 + 8, Math.min(box.height / 2 - 8, event.clientY - box.top - box.height / 2)),
    });
  }
  function nudge(event: KeyboardEvent<HTMLDivElement>) {
    const x = event.key === "ArrowRight" ? 10 : event.key === "ArrowLeft" ? -10 : 0;
    const y = event.key === "ArrowDown" ? 10 : event.key === "ArrowUp" ? -10 : 0;
    if (!x && !y) return;
    event.preventDefault();
    const { width, height } = event.currentTarget.getBoundingClientRect();
    setPointer((current) => ({
      x: Math.max(-width / 2 + 8, Math.min(width / 2 - 8, current.x + x)),
      y: Math.max(-height / 2 + 8, Math.min(height / 2 - 8, current.y + y)),
    }));
  }

  return <div className="showcase">
    <div className="demo-heading">
      <span><span className="signal" />{t("connected")}</span>
      <span>{t("interactive")}</span>
    </div>
    <div className="demo-tabs" role="tablist" aria-label={t("features")}>
      {tabs.map((item, index) => {
        const Icon = icons[item];
        return <button key={item} type="button" role="tab" id={id + "-" + item} aria-selected={item === tab}
          aria-controls={id + "-panel"} tabIndex={item === tab ? 0 : -1} onKeyDown={(event) => rotateTab(event, index)}
          onClick={(event) => { setAnimate(event.detail > 0); setTab(item); }}>
          <Icon size={17} strokeWidth={1.75} aria-hidden /><span>{t(item)}</span>
          {item === tab && <motion.span layoutId={id + "-selection"} className="demo-selected"
            transition={animate && !reduced ? { type: "spring", stiffness: 420, damping: 34 } : { duration: 0 }} />}
        </button>;
      })}
    </div>
    <div className="demo-workspace" role="tabpanel" id={id + "-panel"} aria-labelledby={id + "-" + tab} tabIndex={0}>
      <div className="demo-desktop">
        <div className="demo-device"><Monitor size={16} strokeWidth={1.75} aria-hidden />{t("pc")}</div>
        {tab === "code" && <>
          <h2>{t("codeTitle")}</h2>
          <p>{t("codeDescription")}</p>
          <p className="demo-privacy"><ShieldCheck size={17} strokeWidth={1.75} aria-hidden />{t("codeStays")}</p>
        </>}
        {tab === "files" && <>
          <h2>{t("filesTitle")}</h2>
          <p>{t("filesDescription")}</p>
          <button className="demo-drop" type="button" onClick={transfer} disabled={progress >= 0 && progress < 100}>
            <FileUp size={20} strokeWidth={1.75} aria-hidden />{t("sendFile")}
          </button>
          {progress >= 0 && <>
            <progress value={progress} max={100} aria-label={t("transferProgress")} />
            <div className="demo-measure" aria-live="polite">{progress === 100 ? t("transferDone") : t("transferPreview", { progress })}</div>
          </>}
        </>}
        {tab === "alerts" && <>
          <h2>{t("alertsTitle")}</h2>
          <p>{t("sampleMessage")}</p>
          <form className="demo-reply" onSubmit={sendReply}>
            <input aria-label={t("reply")} placeholder={t("reply")} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={100} required />
            <button className="button icon-button" type="submit" aria-label={t("sendReply")}><ArrowRight size={17} strokeWidth={1.75} aria-hidden /></button>
          </form>
          <button className="text-link demo-link" type="button" onClick={() => setOpened(true)}><Link2 size={16} strokeWidth={1.75} aria-hidden />{t("sendLink")}<ArrowUpRight size={14} strokeWidth={1.75} aria-hidden /></button>
        </>}
        {tab === "media" && <>
          <h2>{t("mediaTitle")}</h2>
          <div className="demo-player">
            <button className="button icon-button" aria-label={t(playing ? "pause" : "play")} onClick={() => setPlaying(!playing)}>
              {playing ? <Pause size={18} strokeWidth={1.75} aria-hidden /> : <Play size={18} strokeWidth={1.75} aria-hidden />}
            </button>
            <span>{t(playing ? "playing" : "paused")}</span>
          </div>
          <label className="demo-volume"><Volume2 size={17} strokeWidth={1.75} aria-hidden />
            <input aria-label={t("volume")} type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
            <output>{volume}%</output>
          </label>
          <div className="demo-slide">
            <button className="button icon-button" aria-label={t("previousSlide")} onClick={() => setSlide(Math.max(1, slide - 1))} disabled={slide === 1}><ArrowLeft size={16} strokeWidth={1.75} aria-hidden /></button>
            <span aria-live="polite">{t("slide", { slide })}</span>
            <button className="button icon-button" aria-label={t("nextSlide")} onClick={() => setSlide(Math.min(5, slide + 1))} disabled={slide === 5}><ArrowRight size={16} strokeWidth={1.75} aria-hidden /></button>
          </div>
        </>}
      </div>
      <div className="demo-phone">
        <div className="demo-device"><Smartphone size={16} strokeWidth={1.75} aria-hidden />{t("phone")}</div>
        {tab === "code" && <div className="demo-code">
          <strong>{t("codePhone")}</strong>
          <code>{sampleCode}</code>
          <CopyButton text={sampleCode} label={t("copyCode", { code: sampleCode })} />
        </div>}
        {tab === "files" && <><FileUp size={28} strokeWidth={1.75} aria-hidden /><strong>{t("sampleFile")}</strong><small aria-live="polite">{t(progress === 100 ? "transferDone" : "filesPhone")}</small></>}
        {tab === "alerts" && <><Bell size={26} strokeWidth={1.75} aria-hidden /><strong>{t(opened ? "linkReceived" : "alertsPhone")}</strong><small aria-live="polite">{sent ? t("replyPreview", { reply: sent }) : t("alertsPhoneHint")}</small></>}
        {tab === "media" && <>
          <div className="demo-pad" role="group" tabIndex={0} aria-label={t("trackpadHint")} onKeyDown={nudge}
            onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); point(event); }}
            onPointerMove={(event) => { if (event.buttons) point(event); }}>
            <span style={{ translate: pointer.x + "px " + pointer.y + "px" }} />
          </div>
          <strong>{t("trackpad")}</strong><small>{t("trackpadHint")}</small>
        </>}
      </div>
    </div>
    <div className="demo-footer"><Check size={15} strokeWidth={1.75} aria-hidden />{t("exampleOnly")}</div>
  </div>;
}
