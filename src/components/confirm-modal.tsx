"use client"

import { AlertTriangle } from "lucide-react"
import { Modal, ModalActions } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"

interface ConfirmModalProps {
  message: string
  title?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Colours the confirm button; destructive actions use "danger". */
  tone?: "danger" | "accent"
  onConfirm: () => void
  onCancel: () => void
}

/**
 * In-app confirmation dialog used in place of the browser's window.confirm.
 * Focus starts on the cancel button so Enter never confirms by accident.
 */
export function ConfirmModal({
  message,
  title = "Emin misin?",
  confirmLabel = "Onayla",
  cancelLabel = "Vazgeç",
  tone = "danger",
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Modal
      id="confirm"
      icon={AlertTriangle}
      tone={tone}
      size="sm"
      layer="top"
      title={title}
      description={message}
      onClose={onCancel}
    >
      <ModalActions className="mt-0">
        <Button onClick={onCancel} data-autofocus="">
          {cancelLabel}
        </Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </ModalActions>
    </Modal>
  )
}
