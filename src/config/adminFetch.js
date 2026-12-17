import { API_URL } from "./api";

export const ADMIN_PASSWORD = "Canalizadoras123";
const SESSION_KEY = "adminKey";

// La sesión se comparte entre las páginas del panel mientras la pestaña siga abierta.
export const getAdminSession = () => sessionStorage.getItem(SESSION_KEY) || "";
export const setAdminSession = (key) => sessionStorage.setItem(SESSION_KEY, key);

// El backend en Railway puede tardar en responder si la conexión a la base
// se quedó muerta; cada intento tiene timeout y se reintenta hasta 3 veces.
export async function fetchAdmin(path, { apiKey, params, signal }) {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== "" && v != null)
  ).toString();
  const url = `${API_URL}${path}${qs ? `?${qs}` : ""}`;

  let lastError;
  for (let intento = 1; intento <= 3; intento++) {
    const attempt = new AbortController();
    const timeoutId = setTimeout(() => attempt.abort(), 15000);
    const onOuterAbort = () => attempt.abort();
    signal.addEventListener("abort", onOuterAbort);
    try {
      const res = await fetch(url, {
        headers: { "x-admin-key": apiKey },
        signal: attempt.signal,
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch (e) {
      lastError = e;
      if (signal.aborted) throw e;
    } finally {
      clearTimeout(timeoutId);
      signal.removeEventListener("abort", onOuterAbort);
    }
  }
  throw lastError;
}
