// draw returns true while the camera or photographs are still moving.
export function createWallAnimation(draw: (delta: number) => boolean) {
  let frame = 0
  let previous = 0
  let visible = false

  function request() {
    if (visible && !frame) frame = requestAnimationFrame(tick)
  }

  function tick(now: number) {
    frame = 0
    const delta = previous ? Math.min((now - previous) / 1000, 0.05) : 1 / 60
    previous = now
    if (draw(delta)) request()
    else previous = 0
  }

  function setVisible(value: boolean) {
    visible = value
    if (visible) request()
    else {
      cancelAnimationFrame(frame)
      frame = 0
      previous = 0
    }
  }

  return { request, setVisible }
}
