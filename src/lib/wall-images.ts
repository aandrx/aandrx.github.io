// Ordered like the <picture> sources so WebGL can reuse the browser's cached poster.
export const wallSizes = [
  { media: '(max-width: 480px) and (max-resolution: 1.5dppx)', width: 720 },
  { media: '(max-width: 600px)', width: 1080 },
  { media: '(max-width: 1024px)', width: 1440 },
]

export function wallImage(src: string, width: number) {
  return src.replace('/works/', `/works/${width}/`)
}
