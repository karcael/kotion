import type { Extensions } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import Placeholder from "@tiptap/extension-placeholder"
import TaskList from "@tiptap/extension-task-list"
import TaskItem from "@tiptap/extension-task-item"
import { ImageBlock } from "./image-block"
import Underline from "@tiptap/extension-underline"
import Link from "@tiptap/extension-link"
import { TextStyle } from "@tiptap/extension-text-style"
import { PaletteColor, PaletteHighlight } from "../menus/color-marks"
import { CodeBlock } from "./code-block"
import { Table } from "@tiptap/extension-table"
import { TableCellExtended } from "./table-cell-extended"
import { TableHeaderExtended } from "./table-header-extended"
import { TableRowExtended } from "./table-row-extended"
import { ScrollAwareTableView } from "../table/table-view"
import { WideTables } from "../table/wide-tables"
import { toTableLayout } from "@/lib/table-width"
import { Columns, Column } from "./columns"
import { PageLink } from "./page-link"
import { Callout } from "./callout"
import { Toggle, ToggleSummary, ToggleContent } from "./toggle"
import { SubPage } from "./sub-page"
import { Attachment } from "./attachment"
import { LinkCard } from "./link-card"
import { Embed } from "./embed"
import { UrlPaste } from "./url-paste"
import { MentionNodes } from "./mention"
import { MentionSuggestion } from "../menus/mention-menu"
import { SlashCommand } from "../slash-command"

interface ExtensionOptions {
  onImageRequest?: (range: { from: number; to: number }) => void
  onPageLinkRequest?: (range: { from: number; to: number }) => void
  /** Token of the public page the editor shows (read-only, no session). */
  publicToken?: string
}

export function getEditorExtensions(opts: ExtensionOptions = {}): Extensions {
  return [
    StarterKit.configure({
      codeBlock: false,
      // Link and Underline are added separately below with custom
      // configuration, so disable StarterKit's own versions (avoids the
      // duplicate-registration warning).
      link: false,
      underline: false,
      dropcursor: { color: "var(--accent-c)", width: 2 },
    }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading"
          ? `Başlık ${node.attrs.level}`
          : 'Yazmaya başla veya komutlar için "/" tuşuna bas...',
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    // The standard "image" node with width, alignment, caption and upload
    // on paste or drop; see image-block.ts.
    ImageBlock,
    // Text and highlight colours store palette keys; see menus/text-colors.ts.
    PaletteHighlight,
    Underline,
    Link.configure({
      // All link clicks are handled by the single click handler in editor.tsx.
      // Leaving this on would also open the page-link's <a>, causing a double
      // navigation (both new tab and same-tab route) alongside router.push.
      openOnClick: false,
      // "ornek.com" typed or pasted becomes https://ornek.com, as in the
      // link field of the format bar.
      defaultProtocol: "https",
      HTMLAttributes: { class: "text-accent underline cursor-pointer" },
    }),
    TextStyle,
    PaletteColor,
    CodeBlock,
    Columns,
    Column,
    // renderWrapper keeps the scrolling wrapper in read-only pages too, where
    // the resizable node view (and its wrapper) is not used.
    // `layout` says whether the table may leave the text column; see
    // table/wide-tables.ts.
    Table.extend({
      addAttributes() {
        return {
          ...this.parent?.(),
          layout: {
            default: "auto",
            parseHTML: (element) => toTableLayout(element.getAttribute("data-layout")),
            renderHTML: (attributes) => {
              const layout = toTableLayout(attributes.layout)
              return layout === "auto" ? {} : { "data-layout": layout }
            },
          },
        }
      },
    }).configure({
      resizable: true,
      renderWrapper: true,
      cellMinWidth: 120,
      View: ScrollAwareTableView,
    }),
    WideTables.configure({ cellMinWidth: 120 }),
    TableRowExtended,
    TableCellExtended,
    TableHeaderExtended,
    PageLink,
    Callout,
    Toggle,
    ToggleSummary,
    ToggleContent,
    SubPage,
    Attachment.configure({ publicToken: opts.publicToken ?? null }),
    LinkCard,
    Embed,
    UrlPaste,
    // After StarterKit and TaskItem on purpose: a keymap registered later
    // runs first, so Enter on a selected date opens its picker instead of
    // splitting the list item.
    ...MentionNodes,
    MentionSuggestion,
    SlashCommand.configure({
      onImageRequest: opts.onImageRequest,
      onPageLinkRequest: opts.onPageLinkRequest,
    }),
  ]
}
