import { foldForSearch } from "@/lib/text-fold"

/** Hand-picked icons shown first in the picker. */
export const FAVORITE_ICONS = [
  "FileText", "ClipboardList", "CalendarDays", "Folder", "Star", "BookOpen",
  "ListChecks", "Lightbulb", "House", "Users", "Target", "Heart",
  "Flag", "Briefcase", "PenLine", "Code", "Music", "MapPin",
  "Clock", "CircleCheck", "Bookmark", "MessageSquare", "Wallet", "Sun",
]

/**
 * Turkish search words (already folded to plain letters) and the fragments of
 * English icon names they stand for. Icon names are English, so this is what
 * lets "takvim" find the calendar icons.
 */
const TURKISH_WORDS: Record<string, string[]> = {
  ev: ["house", "home"],
  takvim: ["calendar"],
  kitap: ["book", "library"],
  saat: ["clock", "watch", "timer", "alarm"],
  zaman: ["clock", "timer", "hourglass", "history"],
  yildiz: ["star"],
  kalp: ["heart"],
  ayar: ["settings", "sliders", "cog"],
  kullanici: ["user"],
  kisi: ["user", "person"],
  kilit: ["lock"],
  anahtar: ["key"],
  ara: ["search"],
  dosya: ["file"],
  sayfa: ["file", "sticky", "notebook"],
  klasor: ["folder"],
  gorsel: ["image", "camera"],
  resim: ["image"],
  fotograf: ["camera", "image"],
  kamera: ["camera"],
  muzik: ["music"],
  video: ["video", "film", "clapperboard"],
  film: ["film", "clapperboard"],
  posta: ["mail"],
  mektup: ["mail"],
  telefon: ["phone"],
  mesaj: ["message"],
  sohbet: ["message"],
  harita: ["map"],
  konum: ["pin", "navigation", "locate"],
  araba: ["car"],
  ucak: ["plane"],
  tren: ["train"],
  gemi: ["ship", "sailboat"],
  bisiklet: ["bike"],
  roket: ["rocket"],
  gunes: ["sun"],
  ay: ["moon"],
  bulut: ["cloud"],
  yagmur: ["rain", "umbrella"],
  kar: ["snow"],
  ates: ["flame"],
  su: ["droplet", "waves"],
  agac: ["tree"],
  cicek: ["flower"],
  yaprak: ["leaf"],
  dag: ["mountain"],
  kedi: ["cat"],
  kopek: ["dog"],
  kus: ["bird"],
  balik: ["fish"],
  para: ["dollar", "coins", "banknote", "wallet", "euro"],
  cuzdan: ["wallet"],
  kart: ["credit"],
  alisveris: ["shopping", "store"],
  sepet: ["basket", "shopping"],
  hediye: ["gift"],
  odul: ["trophy", "award", "medal"],
  kupa: ["trophy"],
  hedef: ["target", "goal"],
  bayrak: ["flag"],
  fikir: ["lightbulb"],
  ampul: ["lightbulb"],
  kalem: ["pen"],
  liste: ["list"],
  tablo: ["table"],
  grafik: ["chart"],
  kod: ["code", "terminal"],
  bilgisayar: ["monitor", "laptop", "computer"],
  yazici: ["printer"],
  bildirim: ["bell"],
  zil: ["bell"],
  cop: ["trash"],
  kopyala: ["copy"],
  kaydet: ["save"],
  indir: ["download"],
  yukle: ["upload"],
  paylas: ["share"],
  baglanti: ["link"],
  goz: ["eye"],
  onay: ["check"],
  ekle: ["plus"],
  arti: ["plus"],
  eksi: ["minus"],
  ok: ["arrow", "chevron"],
  soru: ["question", "help"],
  bilgi: ["info"],
  uyari: ["alert", "triangle"],
  guvenlik: ["shield", "lock"],
  kalkan: ["shield"],
  hata: ["bug"],
  saglik: ["heartpulse", "pill", "stethoscope", "activity"],
  ilac: ["pill"],
  yemek: ["utensils", "pizza", "salad", "soup"],
  kahve: ["coffee"],
  okul: ["school", "graduation"],
  egitim: ["graduation", "school", "book"],
  is: ["briefcase"],
  canta: ["briefcase", "backpack"],
  bina: ["building"],
  magaza: ["store"],
  hastane: ["hospital"],
  oyun: ["gamepad", "dice", "puzzle"],
  spor: ["dumbbell", "volleyball", "trophy"],
  dunya: ["globe", "earth"],
  not: ["notebook", "sticky"],
  pano: ["clipboard"],
  etiket: ["tag"],
  yerimi: ["bookmark"],
  filtre: ["filter"],
  yenile: ["refresh", "rotate"],
  renk: ["palette", "paint"],
  boya: ["paint", "brush", "palette"],
  sihir: ["wand", "sparkle"],
  simsek: ["zap"],
  enerji: ["zap", "battery"],
  pil: ["battery"],
  ag: ["wifi", "network"],
  veritabani: ["database"],
  sunucu: ["server"],
  mikrofon: ["mic"],
  kulaklik: ["headphone"],
  ses: ["volume", "speaker"],
  gozluk: ["glasses"],
  tac: ["crown"],
  elmas: ["gem", "diamond"],
  bebek: ["baby"],
  el: ["hand"],
  begen: ["thumbs"],
  gulen: ["smile", "laugh"],
  yuz: ["smile", "laugh", "frown"],
  cadir: ["tent"],
  deniz: ["waves", "sailboat"],
}

const TURKISH_ENTRIES = Object.entries(TURKISH_WORDS)

/**
 * Filters icon names by a search text typed in Turkish or English. A name
 * matches when it contains the text itself or a fragment that a Turkish word
 * starting with the text stands for.
 */
export function searchIconNames(query: string, names: string[]): string[] {
  const q = foldForSearch(query.trim()).replace(/\s+/g, "")
  if (!q) return names

  const fragments = new Set<string>([q])
  for (const [word, targets] of TURKISH_ENTRIES) {
    // One-letter input would match almost every word; ask for two letters.
    if (word === q || (q.length >= 2 && word.startsWith(q))) {
      for (const target of targets) fragments.add(target)
    }
  }
  const list = [...fragments]
  return names.filter((name) => {
    const lower = name.toLowerCase()
    return list.some((fragment) => lower.includes(fragment))
  })
}
