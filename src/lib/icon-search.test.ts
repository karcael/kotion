import { describe, expect, it } from "vitest"
import { icons } from "lucide-react"
import { FAVORITE_ICONS, searchIconNames } from "./icon-search"

const names = ["CalendarDays", "BookOpen", "House", "Star", "Lock", "ArrowUp", "Heart"]

describe("searchIconNames", () => {
  it("returns everything for an empty query", () => {
    expect(searchIconNames("  ", names)).toEqual(names)
  })

  it("matches the English icon name, ignoring case", () => {
    expect(searchIconNames("book", names)).toEqual(["BookOpen"])
  })

  it("finds icons by a Turkish word", () => {
    expect(searchIconNames("takvim", names)).toEqual(["CalendarDays"])
    expect(searchIconNames("kitap", names)).toEqual(["BookOpen"])
    expect(searchIconNames("ev", names)).toEqual(["House"])
  })

  it("accepts Turkish letters, upper case and the plain spelling alike", () => {
    expect(searchIconNames("yıldız", names)).toEqual(["Star"])
    expect(searchIconNames("YILDIZ", names)).toEqual(["Star"])
    expect(searchIconNames("yildiz", names)).toEqual(["Star"])
  })

  it("matches a Turkish word from its first letters", () => {
    expect(searchIconNames("takv", names)).toEqual(["CalendarDays"])
  })

  it("returns nothing when no name or word matches", () => {
    expect(searchIconNames("qqqq", names)).toEqual([])
  })
})

describe("FAVORITE_ICONS", () => {
  it("only lists icons that exist in the installed icon set", () => {
    const missing = FAVORITE_ICONS.filter((name) => !(name in icons))
    expect(missing).toEqual([])
  })
})
