import * as THREE from 'three'

export function fitPhotoWithinBounds(boundsWidth: number, boundsHeight: number, aspect: number) {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : boundsWidth / boundsHeight
  if (boundsWidth / safeAspect <= boundsHeight) {
    return { width: boundsWidth, height: boundsWidth / safeAspect }
  }
  return { width: boundsHeight * safeAspect, height: boundsHeight }
}

// One bare photograph: the whole image on a plane of its own shape, never
// stretched, cropped or framed. Kept apart from the component so it is testable.
export function createWallPhoto(item: { width: number; height: number; aspect: number }) {
  const fit = fitPhotoWithinBounds(item.width, item.height, item.aspect)
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false })
  const photo = new THREE.Group()
  photo.add(new THREE.Mesh(new THREE.PlaneGeometry(fit.width, fit.height), material))
  return { photo, material }
}
