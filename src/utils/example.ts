/** The example project: two short clips from the Visioo Lab and a loop made for this app. */
const canPlayMp4 = () =>
  document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"') !== ''

export async function fetchExampleFiles(): Promise<File[]> {
  const [ext, type] = canPlayMp4() ? ['mp4', 'video/mp4'] : ['webm', 'video/webm']
  const list = [
    [`casa.${ext}`, type],
    [`gradina.${ext}`, type],
    ['muzica.mp3', 'audio/mpeg'],
  ]
  return Promise.all(
    list.map(async ([name, mime]) => {
      const response = await fetch(`/exemplu/${name}`)
      if (!response.ok) throw new Error(`${name}: ${response.status}`)
      return new File([await response.blob()], name, { type: mime })
    }),
  )
}
