import { describe, it, expect } from "vitest"
import {
  addDays,
  describeDate,
  formatDateLabel,
  formatLongDate,
  isIsoDate,
  isValidDate,
  mentionText,
  relativeDayLabel,
  suggestDates,
  toIsoDate,
  todayIso,
  weekdayName,
} from "./date-mention"

// A Monday.
const TODAY = "2026-12-21"

const dates = (query: string) => suggestDates(query, TODAY).map((s) => s.date)

describe("calendar dates", () => {
  it("validates days strictly", () => {
    expect(isValidDate(2026, 2, 28)).toBe(true)
    expect(isValidDate(2026, 2, 29)).toBe(false)
    expect(isValidDate(2028, 2, 29)).toBe(true)
    expect(isValidDate(1900, 2, 29)).toBe(false)
    expect(isValidDate(2000, 2, 29)).toBe(true)
    expect(isValidDate(2026, 2, 31)).toBe(false)
    expect(isValidDate(2026, 4, 31)).toBe(false)
    expect(isValidDate(2026, 12, 31)).toBe(true)
    expect(isValidDate(2026, 13, 1)).toBe(false)
    expect(isValidDate(2026, 0, 1)).toBe(false)
    expect(isValidDate(2026, 1, 0)).toBe(false)
    expect(isValidDate(2026.5, 1, 1)).toBe(false)
    expect(isValidDate(999, 1, 1)).toBe(false)
    expect(isValidDate(10000, 1, 1)).toBe(false)
  })

  it("accepts only real YYYY-MM-DD values", () => {
    expect(isIsoDate("2026-12-21")).toBe(true)
    expect(isIsoDate("2028-02-29")).toBe(true)
    expect(isIsoDate("2026-02-31")).toBe(false)
    expect(isIsoDate("2026-2-3")).toBe(false)
    expect(isIsoDate("2026-12-21T00:00:00Z")).toBe(false)
    expect(isIsoDate(" 2026-12-21")).toBe(false)
    expect(isIsoDate("")).toBe(false)
    expect(isIsoDate(null)).toBe(false)
    expect(isIsoDate(20261221)).toBe(false)
  })

  it("builds ISO values and refuses impossible ones", () => {
    expect(toIsoDate(2026, 1, 5)).toBe("2026-01-05")
    expect(toIsoDate(2026, 12, 21)).toBe("2026-12-21")
    expect(toIsoDate(2026, 2, 30)).toBeNull()
  })

  it("takes today from the local calendar, not from UTC", () => {
    expect(todayIso(new Date(2026, 11, 21, 23, 30))).toBe("2026-12-21")
    expect(todayIso(new Date(2026, 0, 1, 0, 5))).toBe("2026-01-01")
  })

  it("adds days across months, years, leap days and clock changes", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29")
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28")
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30")
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26")
    expect(addDays(TODAY, 0)).toBe(TODAY)
    expect(addDays(TODAY, 365)).toBe("2027-12-21")
  })

  it("names weekdays", () => {
    expect(weekdayName("2026-12-21")).toBe("Pazartesi")
    expect(weekdayName("2026-12-27")).toBe("Pazar")
    expect(weekdayName("2024-02-29")).toBe("Perşembe")
    expect(weekdayName("2000-01-01")).toBe("Cumartesi")
  })
})

describe("formatting", () => {
  it("writes the full Turkish date", () => {
    expect(formatLongDate("2026-12-21")).toBe("21 Aralık 2026")
    expect(formatLongDate("2027-01-05")).toBe("5 Ocak 2027")
    expect(formatLongDate("2026-02-14")).toBe("14 Şubat 2026")
    expect(formatLongDate("2026-08-30")).toBe("30 Ağustos 2026")
  })

  it("names the three days around today", () => {
    expect(relativeDayLabel(TODAY, TODAY)).toBe("Bugün")
    expect(relativeDayLabel("2026-12-22", TODAY)).toBe("Yarın")
    expect(relativeDayLabel("2026-12-20", TODAY)).toBe("Dün")
    expect(relativeDayLabel("2026-12-23", TODAY)).toBeNull()
    expect(relativeDayLabel("2027-01-01", "2026-12-31")).toBe("Yarın")
  })

  it("labels a date relatively when close, fully otherwise", () => {
    expect(formatDateLabel(TODAY, TODAY)).toBe("Bugün")
    expect(formatDateLabel("2026-12-25", TODAY)).toBe("25 Aralık 2026")
  })

  it("describes a date for menus and tooltips", () => {
    expect(describeDate("2026-12-22", TODAY)).toEqual({
      long: "22 Aralık 2026",
      weekday: "Salı",
      relative: "Yarın",
      full: "22 Aralık 2026, Salı",
    })
  })
})

describe("suggestDates", () => {
  it("offers today and tomorrow for an empty query", () => {
    expect(suggestDates("", TODAY)).toEqual([
      { date: TODAY, title: "Bugün", detail: "21 Aralık 2026, Pazartesi" },
      { date: "2026-12-22", title: "Yarın", detail: "22 Aralık 2026, Salı" },
    ])
    expect(dates("   ")).toEqual([TODAY, "2026-12-22"])
  })

  it("understands the relative words, Turkish letters folded", () => {
    expect(dates("bugün")).toEqual([TODAY])
    expect(dates("BUGUN")).toEqual([TODAY])
    expect(dates("bu")).toEqual([TODAY])
    expect(dates("Yarın")).toEqual(["2026-12-22"])
    expect(dates("yarin")).toEqual(["2026-12-22"])
    expect(dates("dün")).toEqual(["2026-12-20"])
  })

  it("finds the next such weekday, never today", () => {
    expect(dates("pazartesi")).toEqual(["2026-12-28"])
    expect(dates("salı")).toEqual(["2026-12-22"])
    expect(dates("SALI")).toEqual(["2026-12-22"])
    expect(dates("çarş")).toEqual(["2026-12-23"])
    expect(dates("carsamba")).toEqual(["2026-12-23"])
    // The exact name first, then the longer one it starts.
    expect(dates("cuma")).toEqual(["2026-12-25", "2026-12-26"])
    expect(dates("pazar")).toEqual(["2026-12-27", "2026-12-28"])
  })

  it("needs two letters before guessing a weekday", () => {
    expect(dates("p")).toEqual([])
    expect(dates("pa")).toEqual(["2026-12-27", "2026-12-28"])
  })

  it("reads numeric dates", () => {
    expect(dates("21.12.2026")).toEqual([TODAY])
    expect(dates("25/12/2026")).toEqual(["2026-12-25"])
    expect(dates("21/12")).toEqual([TODAY])
    expect(dates("21.12.")).toEqual([TODAY])
    expect(dates("5.1")).toEqual(["2026-01-05"])
    expect(dates("2027-01-05")).toEqual(["2027-01-05"])
    expect(dates("15.6.2030")).toEqual(["2030-06-15"])
  })

  it("keeps showing a date while its year is typed", () => {
    expect(dates("21.12.2")).toEqual([TODAY])
    expect(dates("21.12.202")).toEqual([TODAY])
  })

  it("reads a bare day as a day of this month", () => {
    expect(dates("25")).toEqual(["2026-12-25"])
    expect(dates("5.")).toEqual(["2026-12-05"])
  })

  it("reads day and month names", () => {
    expect(dates("21 aralık")).toEqual([TODAY])
    expect(dates("21 ARALIK")).toEqual([TODAY])
    expect(dates("21 aralik 2027")).toEqual(["2027-12-21"])
    expect(dates("5 şub")).toEqual(["2026-02-05"])
    expect(dates("5 sub")).toEqual(["2026-02-05"])
    expect(dates("21 a")).toEqual(["2026-08-21", "2026-12-21"])
    expect(dates("1 mayıs")).toEqual(["2026-05-01"])
  })

  it("rejects dates that do not exist", () => {
    expect(dates("31 şubat")).toEqual([])
    expect(dates("29.02.2026")).toEqual([])
    expect(dates("29.02.2028")).toEqual(["2028-02-29"])
    expect(dates("32.01.2026")).toEqual([])
    expect(dates("12.13")).toEqual([])
    expect(dates("0.1")).toEqual([])
    expect(dates("2026-02-30")).toEqual([])
  })

  it("ignores other text", () => {
    expect(dates("ahmet")).toEqual([])
    expect(dates("21 aralık toplantısı")).toEqual([])
    expect(dates("bugün ne var")).toEqual([])
    expect(dates("2026")).toEqual([])
    expect(dates("21 xyz")).toEqual([])
  })

  it("labels each kind of suggestion", () => {
    expect(suggestDates("pazartesi", TODAY)[0]).toEqual({
      date: "2026-12-28",
      title: "Pazartesi",
      detail: "28 Aralık 2026",
    })
    expect(suggestDates("salı", TODAY)[0]).toEqual({
      date: "2026-12-22",
      title: "Salı",
      detail: "Yarın, 22 Aralık 2026",
    })
    expect(suggestDates("22.12.2026", TODAY)[0]).toEqual({
      date: "2026-12-22",
      title: "22 Aralık 2026",
      detail: "Yarın, Salı",
    })
    expect(suggestDates("25.12.2026", TODAY)[0]).toEqual({
      date: "2026-12-25",
      title: "25 Aralık 2026",
      detail: "Cuma",
    })
  })
})

describe("mentionText", () => {
  it("gives the readable text of each mention", () => {
    expect(mentionText({ type: "dateMention", attrs: { date: "2026-12-21" } })).toBe(
      "21 Aralık 2026"
    )
    expect(mentionText({ type: "pageMention", attrs: { pageId: "a", title: "Plan" } })).toBe(
      "Plan"
    )
    expect(mentionText({ type: "pageMention", attrs: { pageId: "a", title: " " } })).toBe("Adsız")
    expect(
      mentionText({ type: "personMention", attrs: { userId: "u", name: "Ayşe Yılmaz" } })
    ).toBe("@Ayşe Yılmaz")
  })

  it("gives nothing for broken mentions and null for other nodes", () => {
    expect(mentionText({ type: "dateMention", attrs: { date: "2026-02-31" } })).toBe("")
    expect(mentionText({ type: "personMention", attrs: { userId: "u", name: "" } })).toBe("")
    expect(mentionText({ type: "personMention" })).toBe("")
    expect(mentionText({ type: "paragraph" })).toBeNull()
    expect(mentionText({})).toBeNull()
  })
})
