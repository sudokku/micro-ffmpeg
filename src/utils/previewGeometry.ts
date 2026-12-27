import type { Clip, ClipSettings } from '../store/types'

/** The picture left after rotate, resize and crop, in the order buildVfFilter applies them. */
export function pictureBox(clip: Clip, settings: ClipSettings | undefined) {
  const turned = settings?.rotation === 90 || settings?.rotation === 270
  const turnedWidth = (turned ? clip.sourceHeight : clip.sourceWidth) || 1280
  const turnedHeight = (turned ? clip.sourceWidth : clip.sourceHeight) || 720
  const { width: fullWidth, height: fullHeight } = settings?.resize ?? { width: turnedWidth, height: turnedHeight }
  const crop = settings?.crop ?? { x: 0, y: 0, width: fullWidth, height: fullHeight }
  return { turnedWidth, turnedHeight, fullWidth, fullHeight, crop }
}

/** Draws one frame as the export will show it, without the colour filters (CSS does those). */
export function drawPicture(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  clip: Clip,
  settings: ClipSettings | undefined,
) {
  const { turnedWidth, turnedHeight, fullWidth, fullHeight, crop } = pictureBox(clip, settings)
  const k = Math.min(1, 1920 / Math.max(crop.width, crop.height))
  const width = Math.max(1, Math.round(crop.width * k))
  const height = Math.max(1, Math.round(crop.height * k))
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(k, 0, 0, k, -crop.x * k, -crop.y * k)
  ctx.scale(fullWidth / turnedWidth, fullHeight / turnedHeight)
  ctx.translate(turnedWidth / 2, turnedHeight / 2)
  ctx.scale(settings?.flipH ? -1 : 1, settings?.flipV ? -1 : 1)
  ctx.rotate(((settings?.rotation ?? 0) * Math.PI) / 180)
  ctx.drawImage(video, -clip.sourceWidth / 2, -clip.sourceHeight / 2, clip.sourceWidth, clip.sourceHeight)
}

/** CSS filters close to ffmpeg's boxblur, hue and eq. `pixel`: CSS pixels for one pixel of the clip. */
export function cssFilter(settings: ClipSettings | undefined, pixel: number): string {
  if (!settings) return 'none'
  const { blur: r, hue, contrast, brightness, saturation } = settings
  const list: string[] = []
  // boxblur=r:r is r passes of a box of 2r+1 pixels
  if (r > 0) list.push(`blur(${(Math.sqrt((r * ((2 * r + 1) ** 2 - 1)) / 12) * pixel).toFixed(2)}px)`)
  if (hue !== 0) list.push(`hue-rotate(${hue}deg)`)
  if (contrast !== 1) list.push(`contrast(${contrast})`)
  if (brightness !== 0) list.push(`brightness(${1 + brightness})`)
  if (saturation !== 1) list.push(`saturate(${saturation})`)
  return list.join(' ') || 'none'
}
