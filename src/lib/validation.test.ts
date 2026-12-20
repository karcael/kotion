import { describe, it, expect } from "vitest"
import { cleanName, isValidEmail, isValidPassword } from "./validation"

describe("isValidEmail", () => {
  it("accepts an ordinary address", () => {
    expect(isValidEmail("ad.soyad@ornek.com.tr")).toBe(true)
  })
  it("rejects text that is not an address", () => {
    for (const value of ["", "   ", "not-an-email", "a@b", "a b@c.com", "@x.com"]) {
      expect(isValidEmail(value)).toBe(false)
    }
  })
  it("rejects an address longer than 254 characters", () => {
    expect(isValidEmail(`${"a".repeat(250)}@x.com`)).toBe(false)
  })
})

describe("cleanName", () => {
  it("trims a name", () => {
    expect(cleanName("  Kağan  ")).toBe("Kağan")
  })
  it("rejects blank, overlong and non-text names", () => {
    expect(cleanName("   ")).toBeNull()
    expect(cleanName("x".repeat(101))).toBeNull()
    expect(cleanName(12345)).toBeNull()
  })
})

describe("isValidPassword", () => {
  it("accepts eight characters or more", () => {
    expect(isValidPassword("dogru-at-pil")).toBe(true)
  })
  it("rejects short, blank, overlong and non-text values", () => {
    expect(isValidPassword("1234567")).toBe(false)
    expect(isValidPassword("        ")).toBe(false)
    expect(isValidPassword("x".repeat(201))).toBe(false)
    expect(isValidPassword(12345678)).toBe(false)
  })
})
