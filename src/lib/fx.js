// One-shot visual effects drawn on top of everything (legacy launchConfetti /
// showSadFace). They create their own body-level element and remove it when done.

/* ===== SAD FACE ANIMATION ===== */
export function showSadFace() {
  const el = document.createElement('div')
  el.style.cssText = [
    'position:fixed',
    'top:50%',
    'left:50%',
    'transform:translate(-50%,-60%) scale(0)',
    'font-size:90px',
    'z-index:9999',
    'pointer-events:none',
    'transition:transform 0.25s cubic-bezier(.34,1.56,.64,1), opacity 0.3s ease',
    'opacity:0',
    'filter:drop-shadow(0 4px 16px rgba(0,0,0,0.25))',
    'user-select:none',
  ].join(';')
  el.textContent = '😢'
  document.body.appendChild(el)
  // Pop in
  requestAnimationFrame(() => {
    el.style.transform = 'translate(-50%,-60%) scale(1)'
    el.style.opacity = '1'
  })
  // Drift down and fade out
  setTimeout(() => {
    el.style.transition = 'transform 0.7s ease-in, opacity 0.7s ease-in'
    el.style.transform = 'translate(-50%, 10%) scale(0.7)'
    el.style.opacity = '0'
  }, 900)
  setTimeout(() => el.remove(), 1700)
}

/* ===== CONFETTI ===== */
const COLORS = ['#ff595e', '#ffca3a', '#6a4c93', '#1982c4', '#8ac926', '#ff6b6b', '#f9c74f', '#43aa8b', '#f3722c', '#90be6d', '#ff99c8', '#a8dadc']
const EMOJIS = ['🎉', '⭐', '✨', '🌟', '🎊', '💥', '🏆', '🎈']
const COUNT = 90

export function launchConfetti() {
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:9999;'
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d')
  canvas.width = window.innerWidth
  canvas.height = window.innerHeight

  const rand = (list) => list[Math.floor(Math.random() * list.length)]
  const pieces = []
  for (let k = 0; k < COUNT; k++) {
    const isEmoji = Math.random() < 0.18
    pieces.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height * 0.4 - canvas.height * 0.1,
      r: isEmoji ? 0 : (Math.random() * 7 + 4),
      color: rand(COLORS),
      emoji: isEmoji ? rand(EMOJIS) : null,
      shape: rand(['rect', 'circle', 'strip']),
      vx: (Math.random() - 0.5) * 5,
      vy: Math.random() * 4 + 2,
      va: (Math.random() - 0.5) * 0.2,
      angle: Math.random() * Math.PI * 2,
      alpha: 1,
      w: Math.random() * 10 + 5,
      h: Math.random() * 5 + 3,
      fontSize: Math.floor(Math.random() * 18 + 16),
    })
  }

  let frame = 0
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    frame++
    for (const p of pieces) {
      p.x += p.vx
      p.y += p.vy
      p.vy += 0.12
      p.vx *= 0.995
      p.angle += p.va
      if (frame > 55) p.alpha -= 0.022
      if (p.alpha <= 0) continue
      ctx.save()
      ctx.globalAlpha = Math.max(0, p.alpha)
      ctx.translate(p.x, p.y)
      ctx.rotate(p.angle)
      if (p.emoji) {
        ctx.font = p.fontSize + 'px serif'
        ctx.fillText(p.emoji, -p.fontSize / 2, p.fontSize / 2)
      } else {
        ctx.fillStyle = p.color
        if (p.shape === 'circle') {
          ctx.beginPath()
          ctx.arc(0, 0, p.r, 0, Math.PI * 2)
          ctx.fill()
        } else if (p.shape === 'strip') {
          ctx.fillRect(-p.h / 2, -p.w / 2, p.h, p.w)
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        }
      }
      ctx.restore()
    }
    if (frame < 110) requestAnimationFrame(draw)
    else canvas.remove()
  }
  draw()
}
