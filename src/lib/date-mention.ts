// Dates for the inline date mention ("Tarih ve Anma") and the readable text
// of all three mention nodes.
//
// A date is stored as a calendar day, "YYYY-MM-DD", with no time and no time
// zone. All arithmetic below works on day numbers (days since 1970-01-01), so
// nothing ever passes through a UTC midnight that could move the day. Only
// "today" is read from the clock, in the user's local calendar.

import { foldForSearch } from "./text-fold"
import { displayTitle } from "./page-title"

/** A calendar day as "YYYY-MM-DD". */
export type IsoDate = string

export const MONTH_NAMES = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
] as const

/** Indexed like Date.getDay(): 0 is Sunday. */
export const WEEKDAY_NAMES = [
  "Pazar",
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
] as const

export type RelativeDay = "Bugün" | "Yarın" | "Dün"

interface CalendarDay {
  year: number
  month: number
  day: number
}

const MIN_YEAR = 1000
const MAX_YEAR = 9999
const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** True for a day that exists, such as 29 February 2028 but not 2026. */
export function isValidDate(year: number, month: number, day: number): boolean {
  return (
    Number.isInteger(year) &&
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    year >= MIN_YEAR &&
    year <= MAX_YEAR &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month)
  )
}

const pad = (value: number, length: number) => String(value).padStart(length, "0")

/** "YYYY-MM-DD" for a valid day, otherwise null. */
export function toIsoDate(year: number, month: number, day: number): IsoDate | null {
  if (!isValidDate(year, month, day)) return null
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`
}

function parseIso(value: unknown): CalendarDay | null {
  if (typeof value !== "string") return null
  const match = ISO_PATTERN.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  return isValidDate(year, month, day) ? { year, month, day } : null
}

/** True for a stored date value: exactly "YYYY-MM-DD" and a day that exists. */
export function isIsoDate(value: unknown): value is IsoDate {
  return parseIso(value) !== null
}

// Day numbers, after Howard Hinnant's civil calendar algorithms. Day 0 is
// 1970-01-01.
function toDayNumber({ year, month, day }: CalendarDay): number {
  const y = month <= 2 ? year - 1 : year
  const era = Math.floor(y / 400)
  const yearOfEra = y - era * 400
  const shiftedMonth = (month + 9) % 12
  const dayOfYear = Math.floor((153 * shiftedMonth + 2) / 5) + day - 1
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear
  return era * 146097 + dayOfEra - 719468
}

function fromDayNumber(dayNumber: number): CalendarDay {
  const z = dayNumber + 719468
  const era = Math.floor(z / 146097)
  const dayOfEra = z - era * 146097
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365
  )
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100))
  const shiftedMonth = Math.floor((5 * dayOfYear + 2) / 153)
  const day = dayOfYear - Math.floor((153 * shiftedMonth + 2) / 5) + 1
  const month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9
  const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0)
  return { year, month, day }
}

function dayNumberOf(date: IsoDate): number {
  const parsed = parseIso(date)
  if (!parsed) throw new RangeError(`Not a calendar date: ${date}`)
  return toDayNumber(parsed)
}

function isoFromDayNumber(dayNumber: number): IsoDate {
  const { year, month, day } = fromDayNumber(dayNumber)
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`
}

/** Today in the user's local calendar. */
export function todayIso(now: Date = new Date()): IsoDate {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`
}

/** The day `days` days after `date` (before it when negative). */
export function addDays(date: IsoDate, days: number): IsoDate {
  return isoFromDayNumber(dayNumberOf(date) + days)
}

/** 0 for Sunday up to 6 for Saturday, like Date.getDay(). */
function weekdayIndex(date: IsoDate): number {
  // 1970-01-01 was a Thursday (4).
  return (((dayNumberOf(date) + 4) % 7) + 7) % 7
}

export function weekdayName(date: IsoDate): string {
  return WEEKDAY_NAMES[weekdayIndex(date)]
}

/** "21 Aralık 2026". */
export function formatLongDate(date: IsoDate): string {
  const { year, month, day } = fromDayNumber(dayNumberOf(date))
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`
}

/** "Bugün", "Yarın" or "Dün" for the three days around today, else null. */
export function relativeDayLabel(date: IsoDate, today: IsoDate): RelativeDay | null {
  const difference = dayNumberOf(date) - dayNumberOf(today)
  if (difference === 0) return "Bugün"
  if (difference === 1) return "Yarın"
  if (difference === -1) return "Dün"
  return null
}

/** What a date mention shows: the relative word when close, else the full date. */
export function formatDateLabel(date: IsoDate, today: IsoDate): string {
  return relativeDayLabel(date, today) ?? formatLongDate(date)
}

export interface DateDescription {
  /** "22 Aralık 2026" */
  long: string
  /** "Salı" */
  weekday: string
  relative: RelativeDay | null
  /** "22 Aralık 2026, Salı", used as the tooltip. */
  full: string
}

export function describeDate(date: IsoDate, today: IsoDate): DateDescription {
  const long = formatLongDate(date)
  const weekday = weekdayName(date)
  return { long, weekday, relative: relativeDayLabel(date, today), full: `${long}, ${weekday}` }
}

// ---------------------------------------------------------------------------
// Typed queries ("@yarın", "@21.12", "@pazartesi")

/** One date offered in the mention menu. */
export interface DateSuggestion {
  date: IsoDate
  /** First line of the menu row. */
  title: string
  /** Second line of the menu row. */
  detail: string
}

const MAX_SUGGESTIONS = 4
// Weekday names share their first letters, so one letter guesses too much.
const MIN_WEEKDAY_QUERY = 2

const RELATIVE_WORDS: { word: RelativeDay; offset: number }[] = [
  { word: "Bugün", offset: 0 },
  { word: "Yarın", offset: 1 },
  { word: "Dün", offset: -1 },
]

const FOLDED_MONTHS = MONTH_NAMES.map((name) => foldForSearch(name))
const FOLDED_WEEKDAYS = WEEKDAY_NAMES.map((name) => foldForSearch(name))

// "21", "21.", "21.12", "21/12/2026", "21.12.20" (a year still being typed).
const NUMERIC_DATE = /^(\d{1,2})(?:[./](\d{1,2})(?:[./](\d{0,4}))?)?[./]?$/
// "2026-12-21"
const ISO_QUERY = /^(\d{4})-(\d{1,2})-(\d{1,2})$/
// "21 aralık", "21 ara 2026"
const DAY_AND_MONTH = /^(\d{1,2})\.?\s*([a-z]+)(?:\s+(\d{1,4}))?$/

/** A typed year counts once it has four digits; until then the current year. */
function yearOf(typed: string | undefined, today: CalendarDay): number {
  return typed && typed.length === 4 ? Number(typed) : today.year
}

function explicitDates(query: string, today: IsoDate): IsoDate[] {
  const now = fromDayNumber(dayNumberOf(today))

  const iso = ISO_QUERY.exec(query)
  if (iso) {
    const date = toIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
    return date ? [date] : []
  }

  const numeric = NUMERIC_DATE.exec(query)
  if (numeric) {
    const month = numeric[2] ? Number(numeric[2]) : now.month
    const date = toIsoDate(yearOf(numeric[3], now), month, Number(numeric[1]))
    return date ? [date] : []
  }

  const named = DAY_AND_MONTH.exec(query)
  if (named) {
    const day = Number(named[1])
    const year = yearOf(named[3], now)
    const found: IsoDate[] = []
    FOLDED_MONTHS.forEach((month, index) => {
      if (!month.startsWith(named[2])) return
      const date = toIsoDate(year, index + 1, day)
      if (date) found.push(date)
    })
    return found
  }

  return []
}

/**
 * Dates that match what was typed after "@". An empty query offers today and
 * tomorrow. Words are compared with Turkish letters and case folded, and a
 * word may be typed partly ("yar", "çarş", "21 ara"). A weekday means its
 * next occurrence after today. Only days that exist are offered.
 */
export function suggestDates(query: string, today: IsoDate): DateSuggestion[] {
  const folded = foldForSearch(query.trim()).replace(/\s+/g, " ")
  const suggestions: DateSuggestion[] = []
  const seen = new Set<IsoDate>()

  const add = (date: IsoDate, title: string, detail: string) => {
    if (seen.has(date)) return
    seen.add(date)
    suggestions.push({ date, title, detail })
  }

  if (!folded) {
    for (const { word, offset } of RELATIVE_WORDS.slice(0, 2)) {
      const date = addDays(today, offset)
      add(date, word, describeDate(date, today).full)
    }
    return suggestions
  }

  for (const { word, offset } of RELATIVE_WORDS) {
    if (!foldForSearch(word).startsWith(folded)) continue
    const date = addDays(today, offset)
    add(date, word, describeDate(date, today).full)
  }

  if (folded.length >= MIN_WEEKDAY_QUERY) {
    const todayIndex = weekdayIndex(today)
    FOLDED_WEEKDAYS.map((name, index) => ({ name, index }))
      .filter(({ name }) => name.startsWith(folded))
      .map(({ name, index }) => ({
        exact: name === folded,
        index,
        // 1 to 7 days ahead: the same weekday as today means next week.
        date: addDays(today, ((index - todayIndex + 6) % 7) + 1),
      }))
      .sort((a, b) => Number(b.exact) - Number(a.exact) || a.date.localeCompare(b.date))
      .forEach(({ index, date }) => {
        const { long, relative } = describeDate(date, today)
        add(date, WEEKDAY_NAMES[index], relative ? `${relative}, ${long}` : long)
      })
  }

  for (const date of explicitDates(folded, today)) {
    const { long, weekday, relative } = describeDate(date, today)
    add(date, long, relative ? `${relative}, ${weekday}` : weekday)
  }

  return suggestions.slice(0, MAX_SUGGESTIONS)
}

// ---------------------------------------------------------------------------
// Readable text of the mention nodes

/** Names of the three inline mention nodes in the editor schema. */
export const MENTION_NODE = {
  date: "dateMention",
  page: "pageMention",
  person: "personMention",
} as const

interface MentionLike {
  type?: unknown
  attrs?: Record<string, unknown> | null
}

/**
 * The text a mention reads as in plain text (clipboard, search text): the
 * full date, the page title or "@Name". An empty string for a broken
 * mention, null for any other node. The page title is the one stored in the
 * node, which is all a server-side reader has; the search text leaves it out
 * (see extractPlainText), because it may name a page the reader cannot open.
 */
export function mentionText(node: MentionLike): string | null {
  const attrs = node.attrs ?? {}
  switch (node.type) {
    case MENTION_NODE.date:
      return isIsoDate(attrs.date) ? formatLongDate(attrs.date) : ""
    case MENTION_NODE.page:
      return displayTitle(typeof attrs.title === "string" ? attrs.title : null)
    case MENTION_NODE.person: {
      const name = typeof attrs.name === "string" ? attrs.name.trim() : ""
      return name ? `@${name}` : ""
    }
    default:
      return null
  }
}
