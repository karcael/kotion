import { describe, it, expect } from "vitest"
import {
  IMAGE_MIN_WIDTH,
  parseImageAlign,
  parseImageWidth,
  resizedImageWidth,
} from "./image-layout"

describe("parseImageWidth", () => {
  it("reads a stored percentage", () => {
    expect(parseImageWidth("50")).toBe(50)
    expect(parseImageWidth("62.5")).toBe(62.5)
  })

  it("keeps the width between the minimum and the full column", () => {
    expect(parseImageWidth("150")).toBe(100)
    expect(parseImageWidth("2")).toBe(IMAGE_MIN_WIDTH)
  })

  it("returns null when there is no usable width", () => {
    expect(parseImageWidth(null)).toBeNull()
    expect(parseImageWidth("")).toBeNull()
    expect(parseImageWidth("geniş")).toBeNull()
  })
})

describe("parseImageAlign", () => {
  it("accepts the three alignments", () => {
    expect(parseImageAlign("left")).toBe("left")
    expect(parseImageAlign("center")).toBe("center")
    expect(parseImageAlign("right")).toBe("right")
  })

  it("returns null for anything else", () => {
    expect(parseImageAlign("justify")).toBeNull()
    expect(parseImageAlign(null)).toBeNull()
  })
})

describe("resizedImageWidth", () => {
  const base = { startPx: 400, containerPx: 800 }

  it("grows with the right handle", () => {
    expect(resizedImageWidth({ ...base, deltaX: 100, side: "right", align: "left" })).toBe(62.5)
  })

  it("grows with the left handle dragged to the left", () => {
    expect(resizedImageWidth({ ...base, deltaX: -100, side: "left", align: "right" })).toBe(62.5)
  })

  it("grows on both sides of a centred image", () => {
    expect(resizedImageWidth({ ...base, deltaX: 50, side: "right", align: "center" })).toBe(62.5)
    expect(resizedImageWidth({ ...base, deltaX: -50, side: "left", align: "center" })).toBe(62.5)
  })

  it("stays between the minimum and the full column", () => {
    expect(resizedImageWidth({ ...base, deltaX: 900, side: "right", align: "left" })).toBe(100)
    expect(resizedImageWidth({ ...base, deltaX: -900, side: "right", align: "left" })).toBe(
      IMAGE_MIN_WIDTH
    )
  })

  it("rounds to one decimal", () => {
    expect(resizedImageWidth({ startPx: 400, containerPx: 700, deltaX: 0, side: "right", align: "left" })).toBe(57.1)
  })

  it("keeps the full column when nothing could be measured", () => {
    expect(resizedImageWidth({ startPx: 0, containerPx: 0, deltaX: 10, side: "right", align: "left" })).toBe(100)
  })
})
