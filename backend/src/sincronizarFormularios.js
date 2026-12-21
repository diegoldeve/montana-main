import { createHash } from 'node:crypto'
import { pool } from './db.js'
import { whaapyFetch } from './whaapy.js'

// Los formularios de terediaz.com mandan directo a las campañas de Whaapy y
// dejan customFields.formulario = bienvenida | contacto | empresarial.
// Aquí se traen esos contactos de Whaapy y se copian a public.formularios_web.
const FORMULARIOS = ['bienvenida', 'contacto', 'empresarial']
const INTERVALO_MS = 5 * 60 * 1000
const POR_PAGINA = 50
// Tope de páginas por formulario en cada corrida (la primera vez trae el histórico).
const MAX_PAGINAS = 20

// Tag que se pone en Whaapy a cada envío nuevo de estos formularios, para
// dispararles una automatización (ej. mandar plantilla). Es distinto de
// "sitio web" (formulario de agenda), que ya recibe su propia plantilla.
const TAG_FORMULARIO_WEB = 'web tere diaz'
// Solo se etiquetan envíos recientes: si la tabla se vacía y se vuelve a traer
// el histórico, no se le dispara la automatización a contactos viejos.
const VENTANA_ETIQUETADO_MS = 24 * 60 * 60 * 1000

async function etiquetar(c) {
  const fecha = Date.parse(c.updated_at ?? '')
  if (!Number.isNaN(fecha) && Date.now() - fecha > VENTANA_ETIQUETADO_MS) return
  const res = await whaapyFetch(`/contacts/v1/${c.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ add_tags: [TAG_FORMULARIO_WEB] }),
  })
  if (!res.ok) {
    console.error(`formularios_web: no se pudo etiquetar ${c.id}: ${res.status} ${JSON.stringify(res.data)}`)
  }
}

// Mismo contacto con los mismos datos = mismo envío. Si Whaapy solo cambia
// etiquetas, agente o conversación, la huella no cambia y no se duplica.
function huella(c) {
  const campos = c.custom_fields ?? {}
  const ordenados = Object.fromEntries(Object.keys(campos).sort().map((k) => [k, campos[k]]))
  return createHash('sha1')
    .update(JSON.stringify([c.name ?? null, c.phone_number ?? null, c.email ?? null, ordenados]))
    .digest('hex')
}

async function guardar(formulario, c) {
  const { rowCount } = await pool.query(
    `
    INSERT INTO public.formularios_web
      (whaapy_contact_id, huella, fecha_envio, formulario, nombre, telefono, email, campos)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (whaapy_contact_id, huella) DO NOTHING
    `,
    [
      c.id,
      huella(c),
      c.updated_at ?? new Date().toISOString(),
      formulario,
      c.name ?? null,
      c.phone_number,
      c.email ?? null,
      c.custom_fields ?? {},
    ]
  )
  return rowCount
}

async function sincronizarFormulario(formulario) {
  let nuevos = 0
  let cursor = null
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const body = {
      filters: { custom_fields: { formulario: { eq: formulario } } },
      sort: { field: 'updated_at', order: 'desc' },
      limit: POR_PAGINA,
    }
    if (cursor) body.cursor = cursor
    const res = await whaapyFetch('/contacts/v1/search', {
      method: 'POST',
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      throw new Error(`Whaapy search ${formulario}: ${res.status} ${JSON.stringify(res.data)}`)
    }

    const contactos = res.data?.contacts ?? []
    let nuevosEnPagina = 0
    for (const c of contactos) {
      const insertado = await guardar(formulario, c)
      if (insertado) await etiquetar(c)
      nuevosEnPagina += insertado
    }
    nuevos += nuevosEnPagina

    // Ordenados del más reciente al más antiguo: si en esta página ya no hubo
    // nada nuevo, lo que sigue ya está guardado.
    const { has_more, next_cursor } = res.data?.pagination ?? {}
    if (!nuevosEnPagina || !has_more || !next_cursor) break
    cursor = next_cursor
  }
  return nuevos
}

let corriendo = false

export async function sincronizarFormularios() {
  if (corriendo) return
  corriendo = true
  try {
    for (const formulario of FORMULARIOS) {
      try {
        const nuevos = await sincronizarFormulario(formulario)
        if (nuevos) console.log(`formularios_web: ${nuevos} nuevo(s) de ${formulario}`)
      } catch (e) {
        console.error(`formularios_web sync error (${formulario}):`, e.message)
      }
    }
  } finally {
    corriendo = false
  }
}

export function iniciarSincronizacionFormularios() {
  sincronizarFormularios()
  setInterval(sincronizarFormularios, INTERVALO_MS)
}
