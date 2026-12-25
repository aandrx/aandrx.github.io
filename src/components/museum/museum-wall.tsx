'use client'

import { useEffect, useRef, useState } from 'react'
import { createWallAnimation } from './wall-animation'
import { wallImage, wallSizes } from '@/lib/wall-images'
import * as THREE from 'three'

export type MuseumItem = {
  image: string
  width: number
  height: number
  offsetY: number
  aspect: number
}

export function fitPhotoWithinBounds(boundsWidth: number, boundsHeight: number, aspect: number) {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : boundsWidth / boundsHeight
  if (boundsWidth / safeAspect <= boundsHeight) {
    return { width: boundsWidth, height: boundsWidth / safeAspect }
  }
  return { width: boundsHeight * safeAspect, height: boundsHeight }
}

type Props = {
  items: MuseumItem[]
  selected: number
  onSelect: (index: number) => void
  reduced: boolean
  onReady: (ready: boolean) => void
}

const SPACING = 3

export function MuseumWall({ items, selected, onSelect, reduced, onReady }: Props) {
  const [availability, setAvailability] = useState<'loading' | 'available' | 'unavailable'>('loading')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const selectedRef = useRef(selected)
  const reducedRef = useRef(reduced)
  const onSelectRef = useRef(onSelect)
  const onReadyRef = useRef(onReady)
  const refreshRef = useRef<() => void>()

  selectedRef.current = selected
  reducedRef.current = reduced
  onSelectRef.current = onSelect
  onReadyRef.current = onReady

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      setAvailability('unavailable')
      onReadyRef.current(false)
      return
    }

    setAvailability('available')
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.02

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
    camera.position.set(0, 0.28, 6.1)
    camera.lookAt(0, 0, 0)

    const centerIndex = (items.length - 1) / 2
    const photosGroup = new THREE.Group()
    photosGroup.position.y = 0.12
    const photos: THREE.Group[] = []
    let disposed = false
    let lastReady = false
    const materials: THREE.MeshBasicMaterial[] = []
    const requested = new Set<number>()
    const loader = new THREE.TextureLoader()
    const retries = new Map<number, number>()
    photosGroup.position.x = -(selectedRef.current - centerIndex) * SPACING
    scene.add(photosGroup)

    items.forEach((item, index) => {
      const photo = new THREE.Group()
      photo.position.set((index - centerIndex) * SPACING, item.offsetY, 0)
      photo.userData.index = index

      const fit = fitPhotoWithinBounds(item.width, item.height, item.aspect)
      const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false })
      const art = new THREE.Mesh(new THREE.PlaneGeometry(fit.width, fit.height), material)
      art.position.z = 0
      photo.add(art)

      materials.push(material)
      photos.push(photo)
      photosGroup.add(photo)
    })

    function loadTexture(index: number, attempt = 0) {
      if (!items[index] || requested.has(index)) return
      requested.add(index)
      const original = items[index].image
      const size = wallSizes.find(({ media }) => window.matchMedia(media).matches)
      const src = size && attempt < 2 ? wallImage(original, size.width) : original
      loader.load(src, (texture) => {
        if (disposed) {
          texture.dispose()
          return
        }
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 4
        const material = materials[index]
        material.map = texture
        material.opacity = 1
        material.needsUpdate = true
        if (index === selectedRef.current) loadNeighbors(index)
        animation.request()
      }, undefined, () => {
        if (disposed) return
        if (attempt === 2) {
          requested.delete(index)
          return
        }
        retries.set(index, window.setTimeout(() => {
          retries.delete(index)
          requested.delete(index)
          if (!disposed && Math.abs(index - selectedRef.current) <= 1) loadTexture(index, attempt + 1)
        }, 500 * (attempt + 1)))
      })
    }

    function loadNeighbors(index: number) {
      loadTexture(index - 1)
      loadTexture(index + 1)
    }

    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const pointer = { x: 0, y: 0 }
    let wheelLock = 0

    const fitDepth = (item: MuseumItem) => {
      const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
      const targetWidth = camera.aspect < 1.2 ? 0.92 : 0.8
      const zForWidth = item.width / (2 * halfFov * camera.aspect * targetWidth)
      const targetHeight = camera.aspect < 1.2 ? 0.64 : 0.70
      const zForHeight = item.height / (2 * halfFov * targetHeight)
      return Math.max(zForWidth, zForHeight)
    }

    const resize = () => {
      const parent = canvas.parentElement
      const width = Math.max(1, parent?.clientWidth ?? canvas.clientWidth)
      const height = Math.max(1, parent?.clientHeight ?? canvas.clientHeight)
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.position.z = fitDepth(items[selectedRef.current] ?? items[0])
      camera.updateProjectionMatrix()
      animation.request()
    }

    const move = (direction: number) => {
      const next = Math.max(0, Math.min(items.length - 1, selectedRef.current + direction))
      if (next !== selectedRef.current) onSelectRef.current(next)
    }

    const setPointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      animation.request()
      ndc.set(pointer.x, pointer.y)
      raycaster.setFromCamera(ndc, camera)
      canvas.style.cursor = raycaster.intersectObjects(photos, true).length ? 'pointer' : 'default'
    }

    const clearPointer = () => {
      pointer.x = 0
      pointer.y = 0
      canvas.style.cursor = 'default'
      animation.request()
    }

    let dragStartX = 0
    let dragStartY = 0
    let dragging = false
    let suppressClick = false

    const pointerDown = (event: PointerEvent) => {
      // Reserve canvas focus for keyboard navigation, including after a drag.
      event.preventDefault()
      if (document.activeElement === canvas) canvas.blur()
      try {
        canvas.setPointerCapture(event.pointerId)
      } catch {
        // Pointer capture is optional; drags still end on pointerup inside the canvas.
      }
      dragStartX = event.clientX
      dragStartY = event.clientY
      dragging = true
      suppressClick = false
    }

    const pointerUp = (event: PointerEvent) => {
      dragging = false
      try {
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
      } catch {
        // The pointer may already be released by the browser.
      }
    }

    const pointerDrag = (event: PointerEvent) => {
      setPointer(event)
      if (!dragging) return
      const distanceX = event.clientX - dragStartX
      const distanceY = event.clientY - dragStartY
      if (Math.abs(distanceX) > 42 && Math.abs(distanceX) > Math.abs(distanceY)) {
        dragging = false
        suppressClick = true
        move(distanceX < 0 ? 1 : -1)
      }
    }

    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        move(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        move(1)
      }
    }

    const click = (event: PointerEvent) => {
      if (suppressClick) {
        suppressClick = false
        return
      }
      setPointer(event)
      raycaster.setFromCamera(ndc, camera)
      const hit = raycaster.intersectObjects(photos, true)[0]
      let node: THREE.Object3D | null = hit?.object ?? null
      while (node && node.userData.index === undefined) node = node.parent
      if (node) onSelectRef.current(Number(node.userData.index))
    }

    const wheel = (event: WheelEvent) => {
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey
      if (!horizontal) return
      event.preventDefault()
      if (Date.now() < wheelLock) return
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      if (Math.abs(delta) < 8) return
      wheelLock = Date.now() + 380
      move(delta > 0 ? 1 : -1)
    }

    const animation = createWallAnimation((delta) => {
      let moving = false
      const reducedMotion = reducedRef.current
      function damp(current: number, target: number, speed: number) {
        if (reducedMotion || Math.abs(current - target) < 0.0005) return target
        moving = true
        return THREE.MathUtils.damp(current, target, speed, delta)
      }
      const index = selectedRef.current
      photosGroup.position.x = damp(photosGroup.position.x, -(index - centerIndex) * SPACING, 6)
      camera.position.z = damp(camera.position.z, fitDepth(items[index]), 4)
      camera.position.x = damp(camera.position.x, reducedMotion ? 0 : pointer.x * 0.24, 4)
      camera.position.y = damp(camera.position.y, reducedMotion ? 0.28 : 0.28 + pointer.y * 0.1, 4)
      camera.lookAt(0, 0, 0)
      photos.forEach((group, i) => {
        group.position.z = damp(group.position.z, i === index ? 0.22 : 0, 6)
        group.scale.setScalar(damp(group.scale.x, i === index ? 1.025 : 1, 6))
      })
      renderer.render(scene, camera)
      const ready = Boolean(materials[index].map)
      if (ready !== lastReady) {
        lastReady = ready
        onReadyRef.current(ready)
      }
      return moving
    })

    let inView = false
    let contextLost = false
    const syncVisibility = () => animation.setVisible(inView && !document.hidden && !contextLost)
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      syncVisibility()
    })
    visibility.observe(canvas)
    document.addEventListener('visibilitychange', syncVisibility)
    const onContextLost = () => {
      setAvailability('unavailable')
      contextLost = true
      lastReady = false
      onReadyRef.current(false)
      syncVisibility()
    }
    const onContextRestored = () => {
      setAvailability('available')
      contextLost = false
      syncVisibility()
    }
    canvas.addEventListener('webglcontextlost', onContextLost)
    canvas.addEventListener('webglcontextrestored', onContextRestored)
    refreshRef.current = () => {
      const index = selectedRef.current
      loadTexture(index)
      if (materials[index].map) loadNeighbors(index)
      animation.request()
    }
    resize()
    const observer = new ResizeObserver(resize)
    if (canvas.parentElement) observer.observe(canvas.parentElement)
    canvas.addEventListener('pointerdown', pointerDown)
    canvas.addEventListener('pointerup', pointerUp)
    canvas.addEventListener('pointercancel', pointerUp)
    canvas.addEventListener('pointermove', pointerDrag)
    canvas.addEventListener('pointerleave', clearPointer)
    canvas.addEventListener('click', click)
    canvas.addEventListener('keydown', keyDown)
    canvas.addEventListener('wheel', wheel, { passive: false })
    refreshRef.current()

    return () => {
      disposed = true
      retries.forEach((timer) => window.clearTimeout(timer))
      refreshRef.current = undefined
      animation.setVisible(false)
      visibility.disconnect()
      document.removeEventListener('visibilitychange', syncVisibility)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('pointerup', pointerUp)
      canvas.removeEventListener('pointercancel', pointerUp)
      canvas.removeEventListener('pointermove', pointerDrag)
      canvas.removeEventListener('pointerleave', clearPointer)
      canvas.removeEventListener('click', click)
      canvas.removeEventListener('keydown', keyDown)
      canvas.removeEventListener('wheel', wheel)
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach((entry) => {
            const map = (entry as THREE.MeshBasicMaterial).map
            if (map) map.dispose()
            entry.dispose()
          })
        }
      })
      renderer.dispose()
    }
  }, [items])

  useEffect(() => { refreshRef.current?.() }, [selected, reduced])
  return (
    <canvas
      ref={canvasRef}
      className="museum-canvas"
      data-availability={availability}
      aria-hidden={availability !== 'available'}
      role="group"
      tabIndex={availability === 'available' ? 0 : -1}
      data-presentation="photos-only"
      data-fit="contain"
      data-count={items.length}
      aria-label="Photographs on a gallery wall. Use the left and right arrow keys to move between photographs."
      style={{ display: 'block', width: '100%', height: '100%', touchAction: 'pan-y' }}
    />
  )
}
