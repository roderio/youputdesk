import type { UpdateStatus } from '../../shared/ipc'
import type { UpdaterApi } from '../../preload/updater'
import { toLang, type Lang } from '../../shared/i18n'
import { formatProgress } from '../../shared/update-ui'
import { applyText, backSoon, quipCount, quipText, statusText } from './text'

declare global {
  interface Window {
    updater: UpdaterApi
  }
}

const $ = (id: string) => document.getElementById(id) as HTMLElement
const SKIP_AFTER_MS = 8_000
const QUIP_EVERY_MS = 2_200

let phase: UpdateStatus['phase'] | null = null
let lang: Lang = toLang(new URLSearchParams(location.search).get('lang')) ?? 'en'
applyText(lang)
let quipTimer: number | undefined
let skipTimer: number | undefined
let quipIndex = Math.floor(Math.random() * quipCount(lang))

function nextQuip(): void {
  const el = $('quip')
  el.classList.add('out')
  setTimeout(() => {
    // The download may have finished while the old line faded out.
    if (phase !== 'downloading') return
    quipIndex = (quipIndex + 1) % quipCount(lang)
    el.textContent = quipText(lang, quipIndex)
    el.classList.remove('out')
  }, 200)
}

function enter(next: UpdateStatus['phase'], reduceMotion: boolean): void {
  phase = next
  $('card').className = `card ${next}`
  clearInterval(quipTimer)
  clearTimeout(skipTimer)
  $('skip').classList.remove('shown')
  $('quip').textContent = ''
  if (next === 'downloading') {
    $('quip').textContent = quipText(lang, quipIndex)
    if (!reduceMotion) quipTimer = window.setInterval(nextQuip, QUIP_EVERY_MS)
    skipTimer = window.setTimeout(() => $('skip').classList.add('shown'), SKIP_AFTER_MS)
  }
}

window.updater.onStatus((s) => {
  document.documentElement.classList.toggle('reduce-motion', s.reduceMotion)
  lang = s.language
  applyText(lang)
  if (s.phase !== phase) enter(s.phase, s.reduceMotion)
  // A language change mid-download: the line in view changes with it.
  else if (s.phase === 'downloading') $('quip').textContent = quipText(lang, quipIndex)
  if (s.phase === 'checking') {
    $('status').textContent = statusText(lang, 'checking')
  } else if (s.phase === 'downloading') {
    $('status').textContent = statusText(lang, 'downloading', s.version)
    $('fill').style.transform = `scaleX(${Math.min(100, Math.max(0, s.percent ?? 0)) / 100})`
    $('detail').textContent = s.transferred !== undefined ? formatProgress(s.transferred, s.total, s.bytesPerSecond, lang) : ''
  } else if (s.phase === 'installing') {
    $('status').textContent = statusText(lang, 'installing', s.version)
    $('detail').textContent = backSoon(lang)
  } else if (s.phase === 'opening') {
    $('status').textContent = statusText(lang, 'opening')
    $('detail').textContent = ''
  }
})

$('skip').addEventListener('click', () => window.updater.skip())
