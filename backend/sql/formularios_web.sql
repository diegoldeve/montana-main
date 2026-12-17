-- Envíos de los formularios de terediaz.com (bienvenida, contacto, empresarial).
-- El backend los copia desde Whaapy cada 5 minutos. "campos" guarda los
-- campos personalizados del contacto tal cual estaban en Whaapy.
CREATE TABLE IF NOT EXISTS public.formularios_web (
  id                bigserial PRIMARY KEY,
  created_at        timestamptz NOT NULL DEFAULT now(),   -- cuándo se copió
  fecha_envio       timestamptz NOT NULL,                 -- updated_at del contacto en Whaapy
  whaapy_contact_id text NOT NULL,
  huella            text NOT NULL,                        -- identifica un envío (mismos datos = mismo envío)
  formulario        text NOT NULL,                        -- bienvenida | contacto | empresarial
  nombre            text,
  telefono          text NOT NULL,
  email             text,
  campos            jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (whaapy_contact_id, huella)
);

CREATE INDEX IF NOT EXISTS formularios_web_fecha_envio_idx ON public.formularios_web (fecha_envio DESC);
CREATE INDEX IF NOT EXISTS formularios_web_formulario_idx ON public.formularios_web (formulario);

-- El backend se conecta directo con DATABASE_URL; se activa RLS sin políticas
-- para que la tabla no quede expuesta por la API pública de Supabase.
ALTER TABLE public.formularios_web ENABLE ROW LEVEL SECURITY;
