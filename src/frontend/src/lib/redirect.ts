const AUTH_PREFIX = "/auth";

// Ruta interna a la que volver tras iniciar sesión (?redirect=). Solo rutas propias que empiecen
// por "/" (nunca "//dominio" ni una URL externa) y que no sean otra página de acceso.
export function safeRedirect(search: string) {
  const target = new URLSearchParams(search).get("redirect");

  if (!target || !target.startsWith("/") || target.startsWith("//")) return "/";
  const path = target.split(/[?#]/)[0];

  return path === AUTH_PREFIX || path.startsWith(`${AUTH_PREFIX}/`)
    ? "/"
    : target;
}

// ?volver= de la verificación de cuenta: la misma regla, una ruta interna o nada.
export function safeReturnPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  const path = value.split(/[?#]/)[0];
  return path === AUTH_PREFIX || path.startsWith(`${AUTH_PREFIX}/`)
    ? null
    : value;
}

export const loginPath = (from: string) =>
  from === "/"
    ? "/auth/login"
    : `/auth/login?redirect=${encodeURIComponent(from)}`;
