"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import { NodeSelection } from "@tiptap/pm/state";
import LinkMark from "@tiptap/extension-link";
import ImageMark from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import { codeLanguages } from "@/lib/writing";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { createLowlight } from "lowlight";
import typescript from "highlight.js/lib/languages/typescript";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import powershell from "highlight.js/lib/languages/powershell";
import kotlin from "highlight.js/lib/languages/kotlin";
import rust from "highlight.js/lib/languages/rust";
import {
  Bold, Code, Code2, Heading2, Heading3, ImagePlus, Italic, Lightbulb, Link2, List, ListOrdered,
  Minus, Play, Plus, Quote, SquareArrowUpRight, Strikethrough, Table2, Trash2,
} from "lucide-react";
import { Callout, CardCta, Figure, Video } from "./editor-nodes";
import { MediaPicker } from "./images";
import { StudioDialog } from "./dialog";

const lowlight = createLowlight({ typescript, bash, json, powershell, kotlin, rust });

function blockBoundary(editor: Editor) {
  const selection = editor.state.selection;
  if (selection.$from.depth > 1) return selection.$from.after(1);
  return selection instanceof NodeSelection ? selection.to : null;
}

function insertAtomic(editor: Editor, type: string, attrs?: Record<string, string>) {
  const content = { type, attrs };
  const chain = editor.chain().focus();
  const boundary = blockBoundary(editor);
  return boundary === null ? chain.insertContent(content).run() : chain.insertContentAt(boundary, content).run();
}

function insertTable(editor: Editor) {
  const chain = editor.chain().focus();
  const boundary = blockBoundary(editor);
  if (boundary !== null) chain.insertContentAt(boundary, { type: "paragraph" });
  return chain.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run();
}
const blocks = [
  { key: "h2", Icon: Heading2, run: (e: Editor) => e.chain().focus().setHeading({ level: 2 }).run() },
  { key: "h3", Icon: Heading3, run: (e: Editor) => e.chain().focus().setHeading({ level: 3 }).run() },
  { key: "bullets", Icon: List, run: (e: Editor) => e.chain().focus().toggleBulletList().run() },
  { key: "numbered", Icon: ListOrdered, run: (e: Editor) => e.chain().focus().toggleOrderedList().run() },
  { key: "quote", Icon: Quote, run: (e: Editor) => e.chain().focus().setBlockquote().run() },
  { key: "divider", Icon: Minus, run: (e: Editor) => e.chain().focus().setHorizontalRule().run() },
  { key: "callout", Icon: Lightbulb, run: (e: Editor) => insertAtomic(e, "studioCallout") },
  { key: "image", Icon: ImagePlus },
  { key: "table", Icon: Table2, run: insertTable },
  { key: "code", Icon: Code2, run: (e: Editor) => e.chain().focus().setCodeBlock({ language: "text" }).run() },
  { key: "cta", Icon: SquareArrowUpRight, run: (e: Editor) => insertAtomic(e, "studioCta") },
  { key: "video", Icon: Play, run: (e: Editor) => insertAtomic(e, "studioVideo") },
] as const;

type Menu = { x: number; y: number; query: string; from?: number; to?: number; pointer?: boolean };

export function safeEditorLink(value: string) {
  if (value.startsWith("/") && !value.startsWith("//") && !/[\\\s]/.test(value)) return value;
  const url = URL.parse(value);
  return url && ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
}
function position(editor: Editor) {
  const coords = editor.view.coordsAtPos(editor.state.selection.from);
  const menuWidth = Math.min(300, innerWidth - 24);
  const y = coords.bottom + 8;
  return { x: Math.max(12, Math.min(coords.left, innerWidth - menuWidth - 12)),
    y: y + 260 < innerHeight ? y : Math.max(12, coords.top - Math.min(340, innerHeight * .44) - 12) };
}

export function WritingEditor({ initialHtml, onEditor, onChange }: {
  initialHtml: string; onEditor: (editor: Editor) => void; onChange: (editor: Editor) => void;
}) {
  const t = useTranslations("Studio");
  const [menu, setMenu] = useState<Menu>();
  const [active, setActive] = useState(0);
  const [images, setImages] = useState<File[]>();
  const [link, setLink] = useState<string>();
  const [linkError, setLinkError] = useState(false);
  const ignored = useRef<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const keyboard = useRef<(event: KeyboardEvent) => boolean>(() => false);

  function syncSlash(editor: Editor) {
    const { $from, empty } = editor.state.selection;
    if (!empty || $from.parent.type.name !== "paragraph") { setMenu(undefined); return; }
    const line = $from.parent.textBetween(0, $from.parentOffset);
    const match = /^\/([^\s/]*|[^\n/]{1,25})$/.exec(line);
    const token = $from.start() + ":" + line;
    if (!match || token === ignored.current || line.length > 26) { setMenu(undefined); return; }
    setActive(0);
    setMenu({ ...position(editor), from: $from.start(), to: $from.pos, query: match[1] });
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, codeBlock: false, link: false }),
      LinkMark.configure({ openOnClick: false, autolink: false, isAllowedUri: (value) => !!safeEditorLink(value) }),
      ImageMark,
      Placeholder.configure({ placeholder: t("editorPlaceholder") }),
      TableKit.configure({ table: { resizable: false } }),
      CodeBlockLowlight.configure({ lowlight, defaultLanguage: "text" }),
      Callout, CardCta, Figure, Video,
    ],
    content: initialHtml,
    editorProps: {
      attributes: { "aria-label": t("editor"), role: "textbox", "aria-multiline": "true" },
      handleKeyDown: (_view, event) => keyboard.current(event),
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        setMenu(undefined);
        setImages(files.slice(0, 1));
        return true;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((file) => file.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        setImages(files.slice(0, 1));
        return true;
      },
    },
    onCreate: ({ editor }) => onEditor(editor),
    onUpdate: ({ editor }) => { onChange(editor); syncSlash(editor); },
    onSelectionUpdate: ({ editor }) => { if (editor.isFocused) syncSlash(editor); },
  });

  const format = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive("bold"), italic: editor?.isActive("italic"), code: editor?.isActive("code"),
    strike: editor?.isActive("strike"), link: editor?.isActive("link"), table: editor?.isActive("table"),
    codeBlock: editor?.isActive("codeBlock"), language: editor?.getAttributes("codeBlock").language as string | undefined,
  }) });

  const choices = menu ? blocks.filter(({ key }) => {
    const query = menu.query.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    return key.includes(query) || t("blocks." + key).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(query);
  }) : [];

  function closeSlash() {
    if (menu?.from !== undefined && editor) ignored.current = menu.from + ":" + editor.state.selection.$from.parent.textContent;
    setMenu(undefined);
  }

  function insert(block: (typeof blocks)[number]) {
    if (!editor) return;
    if (menu?.from !== undefined && menu.to !== undefined) editor.chain().focus().deleteRange({ from: menu.from, to: menu.to }).run();
    setMenu(undefined);
    if ("run" in block) block.run(editor);
    else setImages([]);
  }

  useEffect(() => {
    keyboard.current = (event) => {
      if (!menu) return false;
      if (event.key === "Escape") { closeSlash(); return true; }
      if (!choices.length) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        setActive((current) => (current + (event.key === "ArrowDown" ? 1 : -1) + choices.length) % choices.length);
        return true;
      }
      if (event.key === "Enter") { insert(choices[active] ?? choices[0]); return true; }
      return false;
    };
  });

  useEffect(() => {
    if (menu && menuRef.current) {
      const item = menuRef.current.querySelector("[data-selected=true]");
      item?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [active, menu]);

  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof HTMLElement && (menuRef.current?.contains(event.target) || event.target.closest(".studio-add-block"))) return;
      setMenu(undefined);
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [menu]);

  if (!editor) return <p className="studio-empty" role="status">{t("loading")}</p>;

  const selectedMarks = [
    { key: "bold", Icon: Bold, selected: format?.bold, action: () => editor.chain().focus().toggleBold().run() },
    { key: "italic", Icon: Italic, selected: format?.italic, action: () => editor.chain().focus().toggleItalic().run() },
    { key: "inlineCode", Icon: Code, selected: format?.code, action: () => editor.chain().focus().toggleCode().run() },
    { key: "strike", Icon: Strikethrough, selected: format?.strike, action: () => editor.chain().focus().toggleStrike().run() },
    { key: "link", Icon: Link2, selected: format?.link, action: () => { setLink(editor.getAttributes("link").href ?? ""); setLinkError(false); } },
  ];
  const tableActions = [
    ["addRow", () => editor.chain().focus().addRowAfter().run()],
    ["removeRow", () => editor.chain().focus().deleteRow().run()],
    ["addColumn", () => editor.chain().focus().addColumnAfter().run()],
    ["removeColumn", () => editor.chain().focus().deleteColumn().run()],
    ["removeTable", () => editor.chain().focus().deleteTable().run()],
  ] as const;

  return <div className="studio-editor-area">
    <div className="studio-block-tools">
      <button className="button icon-button studio-add-block" type="button" title={t("addBlock")} aria-label={t("addBlock")}
        aria-expanded={!!menu} onClick={() => {
          if (menu) { closeSlash(); return; }
          editor.commands.focus();
          setActive(0);
          setMenu({ ...position(editor), query: "", pointer: true });
        }}>
        <Plus size={19} strokeWidth={1.75} aria-hidden />
      </button>
      <span>{t("slashHint")}</span>
    </div>
    {format?.table && <div className="studio-context-tools" role="group" aria-label={t("blocks.table")}>
      {tableActions.map(([key, action]) => <button type="button" className="button small" key={key} onClick={action}>{t(key)}</button>)}
    </div>}
    {format?.codeBlock && <label className="studio-field studio-code-language"><span>{t("codeLanguage")}</span>
      <select value={format.language ?? "text"} onChange={(event) => editor.chain().focus().updateAttributes("codeBlock", { language: event.target.value }).run()}>
        {codeLanguages.map((language) => <option value={language} key={language}>{t("codeLanguages." + language)}</option>)}
      </select></label>}
    <BubbleMenu editor={editor} options={{ placement: "top", offset: 8 }} updateDelay={0}>
      <div className="studio-bubble" role="toolbar" aria-label={t("formatting")}>
        {selectedMarks.map(({ key, Icon, selected, action }) => <button type="button" className="button icon-button" key={key}
          title={t("marks." + key)} aria-label={t("marks." + key)} aria-pressed={selected ?? false}
          onMouseDown={(event) => event.preventDefault()} onClick={action}><Icon size={17} strokeWidth={1.75} aria-hidden /></button>)}
      </div>
    </BubbleMenu>
    <EditorContent editor={editor} className="studio-prose" />
    {menu && createPortal(<div ref={menuRef} className="studio-slash" style={{ left: menu.x, top: menu.y }}
      data-pointer={menu.pointer || undefined} role="group" aria-label={t("addBlock")}>
      {choices.length ? choices.map(({ key, Icon }, index) => <button key={key} type="button" data-selected={active === index}
        onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActive(index)}
        onClick={() => insert(choices[index])}><Icon size={18} strokeWidth={1.75} aria-hidden />{t("blocks." + key)}</button>)
        : <p>{t("noBlocks")}</p>}
    </div>, document.body)}
    {images && <MediaPicker initialFiles={images} caption onClose={() => { setImages(undefined); editor.commands.focus(); }}
      onChoose={(asset, caption) => {
        insertAtomic(editor, "studioFigure", { src: asset.public_url, alt: asset.alt_text, caption });
        setImages(undefined);
      }} />}
    {link !== undefined && <StudioDialog title={t("marks.link")} onClose={() => setLink(undefined)}>
      <form onSubmit={(event) => {
        event.preventDefault();
        const href = safeEditorLink(link.trim());
        if (!href) { setLinkError(true); return; }
        editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
        setLink(undefined);
      }}>
        <label className="studio-field"><span>{t("linkUrl")}</span>
          <input value={link} maxLength={2048} onChange={(event) => { setLink(event.target.value); setLinkError(false); }} /></label>
        {linkError && <p className="studio-error" role="alert">{t("invalidLink")}</p>}
        <div className="studio-dialog-actions">
          {format?.link && <button type="button" className="button studio-danger" onClick={() => {
            editor.chain().focus().extendMarkRange("link").unsetLink().run(); setLink(undefined);
          }}><Trash2 size={16} strokeWidth={1.75} aria-hidden />{t("remove")}</button>}
          <button className="button primary" type="submit">{t("apply")}</button>
        </div>
      </form>
    </StudioDialog>}
  </div>;
}
