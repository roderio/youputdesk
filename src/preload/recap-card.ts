/** The recap card: a picture of someone's listening stats to share. Drawn here on the PC; nothing is uploaded. */
import { ipcRenderer } from 'electron'
import { formatNumber, isRtl, type Lang, type Messages } from '../shared/i18n'
import { IPC } from '../shared/ipc'
import type { Stats } from '../shared/stats'

export const CARD = { width: 1080, height: 1350 } as const
const PAD = 80
const FONT = '"YouTube Sans", Roboto, "Segoe UI", "Noto Sans Arabic", system-ui, sans-serif'

/** Listening time in words, such as "3 h 25 min". */
export function listeningTime(t: Messages, lang: Lang, seconds: number): string {
  const minutes = Math.round(seconds / 60)
  const n = (x: number) => formatNumber(lang, x)
  return minutes < 60 ? t.stats.minutes(n(minutes)) : t.stats.hoursMinutes(n(Math.floor(minutes / 60)), n(minutes % 60))
}

export function periodName(t: Messages, period: Stats['period']): string {
  return typeof period === 'number' ? String(period) : t.stats.periods[period]
}

/** `text` cut to fit `width`, with an ellipsis. */
function fit(c: CanvasRenderingContext2D, text: string, width: number): string {
  if (c.measureText(text).width <= width) return text
  const chars = [...text]
  while (chars.length > 1 && c.measureText(`${chars.join('')}…`).width > width) chars.pop()
  return `${chars.join('').trimEnd()}…`
}

async function loadCover(url: string): Promise<ImageBitmap | null> {
  if (!url) return null
  try {
    const bytes = (await ipcRenderer.invoke(IPC.statsCover, url)) as Uint8Array<ArrayBuffer> | null
    return bytes ? await createImageBitmap(new Blob([bytes])) : null
  } catch {
    return null // The card is fine without it.
  }
}

/** Draws the card onto `canvas`. */
export async function drawRecap(canvas: HTMLCanvasElement, stats: Stats, t: Messages, lang: Lang, accent: string): Promise<void> {
  const cover = await loadCover(stats.topSongs[0]?.art ?? '')
  canvas.width = CARD.width
  canvas.height = CARD.height
  const c = canvas.getContext('2d')
  if (!c) return
  const rtl = isRtl(lang)
  const inner = CARD.width - PAD * 2
  /** A distance from the side reading starts on. */
  const x = (from: number) => (rtl ? CARD.width - from : from)
  const text = (s: string, from: number, y: number, size: number, opts: { weight?: number; color?: string; alpha?: number; width?: number } = {}) => {
    c.font = `${opts.weight ?? 400} ${size}px ${FONT}`
    c.fillStyle = opts.color ?? '#fff'
    c.globalAlpha = opts.alpha ?? 1
    // Isolated, so "Wham!" keeps its "!" at the end on a right-to-left card.
    c.fillText(`\u2068${fit(c, s, opts.width ?? inner)}\u2069`, x(from), y)
    c.globalAlpha = 1
  }
  c.direction = rtl ? 'rtl' : 'ltr'
  c.textAlign = 'start'
  c.textBaseline = 'alphabetic'

  c.fillStyle = '#0c0c11'
  c.fillRect(0, 0, CARD.width, CARD.height)
  const glow = c.createRadialGradient(x(CARD.width), 0, 0, x(CARD.width), 0, 1000)
  glow.addColorStop(0, accent)
  glow.addColorStop(1, 'transparent')
  c.globalAlpha = 0.42
  c.fillStyle = glow
  c.fillRect(0, 0, CARD.width, CARD.height)
  c.globalAlpha = 1

  const art = 300
  if (cover) {
    // Video thumbnails are wide: take the square in the middle.
    const side = Math.min(cover.width, cover.height)
    const left = x(CARD.width - PAD) - (rtl ? 0 : art)
    c.save()
    c.beginPath()
    c.roundRect(left, PAD, art, art, 28)
    c.clip()
    c.drawImage(cover, (cover.width - side) / 2, (cover.height - side) / 2, side, side, left, PAD, art, art)
    c.restore()
    cover.close()
  }
  const beside = inner - (cover ? art + 40 : 0)
  text(t.stats.recapTitle, PAD, 130, 38, { alpha: 0.75, width: beside })
  text(periodName(t, stats.period), PAD, 215, 76, { weight: 700, width: beside })
  text(listeningTime(t, lang, stats.seconds), PAD, 315, 58, { weight: 700, color: accent, width: beside })
  text(t.stats.time, PAD, 362, 30, { alpha: 0.65, width: beside })

  const tiles: [string, number][] = [[t.stats.plays, stats.plays], [t.stats.songs, stats.songs], [t.stats.artists, stats.artists]]
  tiles.forEach(([label, n], i) => {
    const from = PAD + (i * inner) / 3
    text(formatNumber(lang, n), from, 500, 56, { weight: 700, width: inner / 3 - 20 })
    text(label, from, 542, 28, { alpha: 0.65, width: inner / 3 - 20 })
  })

  text(t.stats.topSongs, PAD, 650, 32, { weight: 700, color: accent })
  stats.topSongs.slice(0, 5).forEach((s, i) => {
    const y = 712 + i * 76
    text(formatNumber(lang, i + 1), PAD, y, 36, { weight: 700, alpha: 0.5 })
    text(s.title, PAD + 60, y - 8, 34, { weight: 600, width: inner - 60 })
    text(s.artist, PAD + 60, y + 25, 25, { alpha: 0.65, width: inner - 60 })
  })

  text(t.stats.topArtists, PAD, 1120, 32, { weight: 700, color: accent })
  stats.topArtists.slice(0, 3).forEach((a, i) => {
    text(formatNumber(lang, i + 1), PAD, 1172 + i * 46, 32, { weight: 700, alpha: 0.5 })
    text(a.name, PAD + 60, 1172 + i * 46, 32, { weight: 600, width: inner - 330 })
  })
  c.textAlign = 'end'
  text('YouputDesk', CARD.width - PAD, 1264, 30, { weight: 700, alpha: 0.75 })
}

export const toPng = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
