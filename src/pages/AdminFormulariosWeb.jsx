import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../style/AdminFormulario.css";
import {
  ADMIN_PASSWORD,
  fetchAdmin,
  getAdminSession,
  setAdminSession,
} from "../config/adminFetch";

const FORMULARIOS = [
  { value: "bienvenida", label: "Bienvenida" },
  { value: "contacto", label: "Contacto" },
  { value: "empresarial", label: "Empresarial" },
];
const etiquetaFormulario = (v) => FORMULARIOS.find((f) => f.value === v)?.label ?? v;

// "google" = trae gclid (clic en la campaña de Google Ads).
const FUENTES = [
  { value: "", label: "Todos" },
  { value: "google", label: "Pauta Google" },
  { value: "sin_pauta", label: "Sin pauta" },
];
const esPautaGoogle = (campos) => Boolean(campos?.gclid);

// "para_quien_es_la_terapia" -> "Para quien es la terapia"
const etiquetaCampo = (k) => {
  const t = k.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function Campos({ campos }) {
  const entradas = Object.entries(campos ?? {}).filter(
    ([k, v]) => k !== "formulario" && v !== "" && v != null
  );
  if (!entradas.length) return "—";
  return (
    <dl className="admin-campos">
      {entradas.map(([k, v]) => (
        <div key={k}>
          <dt>{etiquetaCampo(k)}</dt>
          <dd>{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function AdminFormulariosWeb() {
  const [password, setPassword] = useState(getAdminSession);
  const [authenticated, setAuthenticated] = useState(() => getAdminSession() === ADMIN_PASSWORD);
  const [registros, setRegistros] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [formulario, setFormulario] = useState("");
  const [fuente, setFuente] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(20);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const handleLogin = (e) => {
    e.preventDefault();
    if (password === ADMIN_PASSWORD) {
      setAdminSession(password);
      setAuthenticated(true);
    } else {
      alert("Contraseña incorrecta");
    }
  };

  useEffect(() => {
    if (!authenticated) return;

    const controller = new AbortController();
    const debounce = setTimeout(async () => {
      try {
        setLoading(true);
        setError("");
        const json = await fetchAdmin("/api/formularios-web", {
          apiKey: password,
          params: { q: query.trim(), formulario, fuente, desde, hasta, limit, page },
          signal: controller.signal,
        });
        const data = Array.isArray(json.data) ? json.data : [];
        setRegistros(data);
        setTotal(typeof json.total === "number" ? json.total : data.length);
        setLoading(false);
      } catch (e) {
        if (controller.signal.aborted) return;
        console.error(e);
        setError("No se pudieron cargar los formularios.");
        setLoading(false);
      }
    }, query ? 350 : 0);

    return () => {
      clearTimeout(debounce);
      controller.abort();
    };
  }, [authenticated, password, query, formulario, fuente, desde, hasta, limit, page, reloadKey]);

  const cambiarFiltro = (setter, value) => {
    setter(value);
    setPage(1);
  };

  const hayFiltros = query.trim() || formulario || fuente || desde || hasta;
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  const primero = total ? (page - 1) * limit + 1 : 0;
  const ultimo = (page - 1) * limit + registros.length;

  if (!authenticated) {
    return (
      <section className="admin-login-section">
        <form className="admin-login-box" onSubmit={handleLogin}>
          <h1>Acceso administrador</h1>
          <input
            type="password"
            placeholder="Contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
          <button type="submit">Entrar</button>
        </form>
      </section>
    );
  }

  return (
    <section className="admin-dashboard-section">
      <h1>Formularios recibidos</h1>
      <nav className="admin-tabs">
        <Link className="admin-tab" to="/admin/formulario">Montana</Link>
        <span className="admin-tab activo">Tere Díaz (web)</span>
      </nav>

      <div className="admin-tabs" role="group" aria-label="Fuente">
        {FUENTES.map((f) => (
          <button
            key={f.value}
            type="button"
            className={`admin-tab${fuente === f.value ? " activo" : ""}`}
            aria-pressed={fuente === f.value}
            onClick={() => cambiarFiltro(setFuente, f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="admin-toolbar">
        <input
          type="search"
          className="admin-search"
          placeholder="Buscar por nombre, teléfono o correo…"
          value={query}
          onChange={(e) => cambiarFiltro(setQuery, e.target.value)}
        />
        <select
          className="admin-select"
          value={formulario}
          onChange={(e) => cambiarFiltro(setFormulario, e.target.value)}
        >
          <option value="">Todos los formularios</option>
          {FORMULARIOS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <label className="admin-date">
          Desde
          <input
            type="date"
            value={desde}
            max={hasta || undefined}
            onChange={(e) => cambiarFiltro(setDesde, e.target.value)}
          />
        </label>
        <label className="admin-date">
          Hasta
          <input
            type="date"
            value={hasta}
            min={desde || undefined}
            onChange={(e) => cambiarFiltro(setHasta, e.target.value)}
          />
        </label>
        {(desde || hasta) && (
          <button
            type="button"
            className="admin-clear-dates"
            onClick={() => {
              setPage(1);
              setDesde("");
              setHasta("");
            }}
          >
            Limpiar fechas
          </button>
        )}
      </div>

      {!loading && !error && (
        <div className="admin-total">
          <p>
            Total: <strong>{total}</strong>
            {total > 0 && ` · mostrando ${primero}–${ultimo}`}
          </p>
          <label className="admin-date">
            Ver
            <select
              className="admin-select"
              value={limit}
              onChange={(e) => cambiarFiltro(setLimit, Number(e.target.value))}
            >
              {[20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {error && (
        <div className="admin-error">
          <p>{error}</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)}>
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "40px 0" }}>
          <div className="admin-spinner" aria-label="Cargando formularios" />
        </div>
      ) : (
        !error && (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Formulario</th>
                  <th>Nombre</th>
                  <th>Teléfono</th>
                  <th>Correo</th>
                  <th>Datos</th>
                </tr>
              </thead>
              <tbody>
                {registros.map((r) => (
                  <tr key={r.id}>
                    <td>{new Date(r.fecha_envio).toLocaleString("es-MX")}</td>
                    <td>
                      {etiquetaFormulario(r.formulario)}
                      {esPautaGoogle(r.campos) && (
                        <span className="admin-badge">Pauta Google</span>
                      )}
                    </td>
                    <td>{r.nombre || "—"}</td>
                    <td>{r.telefono}</td>
                    <td>{r.email || "—"}</td>
                    <td>
                      <Campos campos={r.campos} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!registros.length && (
              <p className="admin-empty">
                {hayFiltros
                  ? "Sin resultados para los filtros."
                  : "No hay formularios todavía."}
              </p>
            )}
          </div>
        )
      )}

      {!loading && !error && totalPages > 1 && (
        <nav className="admin-pagination" aria-label="Paginación">
          <button type="button" onClick={() => setPage(1)} disabled={page === 1}>
            «
          </button>
          <button
            type="button"
            onClick={() => setPage((p) => p - 1)}
            disabled={page === 1}
          >
            Anterior
          </button>
          <span>
            Página {page} de {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => p + 1)}
            disabled={page >= totalPages}
          >
            Siguiente
          </button>
          <button
            type="button"
            onClick={() => setPage(totalPages)}
            disabled={page >= totalPages}
          >
            »
          </button>
        </nav>
      )}
    </section>
  );
}

export default AdminFormulariosWeb;
