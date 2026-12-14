import { thumbnail } from './viewer'
opd.render(async ({ ticket, a, preview, embedded }) => {
  try {
    opd.result({ ticket, auto: await thumbnail(a, preview, embedded) })
  } catch (error) {
    opd.result({ ticket, error: String(error.message || error) })
  }
})
