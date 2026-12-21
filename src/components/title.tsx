"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import TextareaAutosize from "react-textarea-autosize"
import { useDebounce } from "@/hooks/use-debounce"
import { UNTITLED } from "@/lib/page-title"

interface TitleProps {
  initialTitle: string
  onChange: (title: string) => void
  onInstantChange?: (title: string) => void
  readOnly?: boolean
}

export function Title({ initialTitle, onChange, onInstantChange, readOnly }: TitleProps) {
  const [title, setTitle] = useState(initialTitle)
  const debouncedTitle = useDebounce(title, 500)
  const onChangeRef = useRef(onChange)
  const lastSavedRef = useRef(initialTitle)

  // Keep the latest onChange without re-running the effects
  // eslint-disable-next-line react-hooks/refs -- latest-value ref, read outside render
  onChangeRef.current = onChange

  // Follow prop changes (page switches)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the field when the page changes
    setTitle(initialTitle)
    lastSavedRef.current = initialTitle
  }, [initialTitle])

  // Save only when the user typed and the value actually changed.
  useEffect(() => {
    if (debouncedTitle === lastSavedRef.current) return
    lastSavedRef.current = debouncedTitle
    onChangeRef.current(debouncedTitle)
  }, [debouncedTitle])

  // A change still waiting for the debounce is sent when the field loses
  // focus or the page is left, so a quick page switch cannot drop it.
  const latestTitleRef = useRef(title)
  // eslint-disable-next-line react-hooks/refs -- latest-value ref, read by flush outside render
  latestTitleRef.current = title
  const flush = useCallback(() => {
    if (latestTitleRef.current === lastSavedRef.current) return
    lastSavedRef.current = latestTitleRef.current
    onChangeRef.current(latestTitleRef.current)
  }, [])
  useEffect(() => flush, [flush])

  return (
    <TextareaAutosize
      value={title}
      readOnly={readOnly}
      aria-label="Sayfa Adı"
      onChange={(e) => {
        setTitle(e.target.value)
        onInstantChange?.(e.target.value)
      }}
      onBlur={flush}
      placeholder={UNTITLED}
      className="w-full resize-none break-words bg-transparent text-4xl font-bold outline-none placeholder:text-muted-foreground"
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault()
          const editor = window.document.querySelector(".ProseMirror")
          if (editor instanceof HTMLElement) {
            editor.focus()
          }
        }
      }}
    />
  )
}
