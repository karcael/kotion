/**
 * AbortSignal that fires after `ms`, or as soon as `parent` aborts.
 * Equivalent to AbortSignal.any([parent, AbortSignal.timeout(ms)]), written
 * out because AbortSignal.any is missing in browsers from before 2024.
 */
export function timeoutSignal(ms: number, parent?: AbortSignal): AbortSignal {
  const controller = new AbortController()
  if (parent?.aborted) {
    controller.abort(parent.reason)
    return controller.signal
  }

  const timer = setTimeout(
    () => controller.abort(new DOMException("Timed out", "TimeoutError")),
    ms
  )
  const onParentAbort = () => controller.abort(parent?.reason)
  parent?.addEventListener("abort", onParentAbort, { once: true })
  controller.signal.addEventListener(
    "abort",
    () => {
      clearTimeout(timer)
      parent?.removeEventListener("abort", onParentAbort)
    },
    { once: true }
  )
  return controller.signal
}
