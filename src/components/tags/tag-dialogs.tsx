"use client"

import { useState } from "react"
import { Palette, Pencil } from "lucide-react"
import { Modal, ModalActions } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"
import { ConfirmModal } from "@/components/confirm-modal"
import { isTagColor, parseTagName, TAG_NAME_MAX_LENGTH, type TagColor } from "@/lib/tag-rules"
import { useTags, type TagItem } from "@/stores/use-tags"
import { TagColorPicker } from "./tag-parts"

interface TagDialogProps {
  tag: TagItem
  onClose: () => void
}

/** Renames a tag. The dialog stays open when the server refuses the name. */
export function RenameTagDialog({ tag, onClose }: TagDialogProps) {
  const [name, setName] = useState(tag.name)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const parsed = parseTagName(name)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    if (parsed.name === tag.name) {
      onClose()
      return
    }
    setSaving(true)
    const ok = await useTags.getState().updateTag(tag.id, { name: parsed.name })
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <Modal
      id="tag-rename"
      title="Etiketi Yeniden Adlandır"
      icon={Pencil}
      size="sm"
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <Field id="tag-rename-name" label="Etiket Adı" error={error}>
        <Input
          id="tag-rename-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
          invalid={error !== null}
          aria-describedby={error ? "tag-rename-name-error" : undefined}
          // Room for spaces that are trimmed away; the rule counts after that.
          maxLength={TAG_NAME_MAX_LENGTH * 2}
          autoComplete="off"
          data-autofocus=""
          onFocus={(e) => e.currentTarget.select()}
        />
      </Field>
      <ModalActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button type="submit" variant="primary" disabled={saving}>
          Kaydet
        </Button>
      </ModalActions>
    </Modal>
  )
}

/** Picks another colour from the palette for a tag. */
export function RecolorTagDialog({ tag, onClose }: TagDialogProps) {
  const [color, setColor] = useState<TagColor>(isTagColor(tag.color) ? tag.color : "gray")
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (color === tag.color) {
      onClose()
      return
    }
    setSaving(true)
    const ok = await useTags.getState().updateTag(tag.id, { color })
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <Modal
      id="tag-color"
      title="Rengi Değiştir"
      description={`“${tag.name}” etiketi için bir renk seç.`}
      icon={Palette}
      size="sm"
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <TagColorPicker value={color} onChange={setColor} autoFocus />
      <ModalActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button type="submit" variant="primary" disabled={saving}>
          Kaydet
        </Button>
      </ModalActions>
    </Modal>
  )
}

/** Asks before deleting a tag; focus starts on "Vazgeç". */
export function DeleteTagDialog({ tag, onClose }: TagDialogProps) {
  const pages =
    tag.pageCount === 0
      ? "Şu an hiçbir sayfada değil."
      : `${tag.pageCount} sayfadan kaldırılacak; sayfalar silinmez.`
  return (
    <ConfirmModal
      title="Etiketi Sil"
      message={`“${tag.name}” etiketi silinecek. ${pages}`}
      confirmLabel="Sil"
      onCancel={onClose}
      onConfirm={() => {
        onClose()
        void useTags.getState().deleteTag(tag.id)
      }}
    />
  )
}
