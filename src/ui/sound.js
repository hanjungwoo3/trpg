/** 소리 파일 없이 브라우저가 직접 만드는 짧은 효과음. */
const KEY = 'trpg:muted'
let context
let muted = false
try {
  muted = localStorage.getItem(KEY) === '1'
} catch {
  // 저장소를 쓸 수 없으면 소리를 켠 채로 시작한다.
}

export const isMuted = () => muted

export function toggleMuted() {
  muted = !muted
  try {
    localStorage.setItem(KEY, muted ? '1' : '0')
  } catch {
    // 이번 화면에서만 적용된다.
  }
}

function beep(frequency, seconds, type, volume) {
  if (muted || typeof AudioContext === 'undefined') return
  context ??= new AudioContext()
  if (context.state === 'suspended') context.resume()
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = type
  oscillator.frequency.value = frequency
  gain.gain.setValueAtTime(volume, context.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + seconds)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start()
  oscillator.stop(context.currentTime + seconds)
}

export const sounds = {
  heads: () => beep(1500, 0.07, 'square', 0.05),
  tails: () => beep(620, 0.06, 'square', 0.04),
  crack: () => beep(170, 0.16, 'sawtooth', 0.09),
  hit: () => beep(95, 0.24, 'square', 0.12),
}
