import { createRemoteJWKSet, jwtVerify, errors } from "jose";
import { Problem } from "../../shared/ports";

const keys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
const invalid = () => new Problem(401, "Token de Firebase inválido o vencido.");

export async function firebaseOwner(project: string, token?: string) {
  if (!project) throw new Problem(503, "Firebase sin configurar.");
  if (!token || token.length > 16384) throw invalid();
  try {
    const { payload, protectedHeader } = await jwtVerify(token, keys, {
      algorithms: ["RS256"],
      issuer: "https://securetoken.google.com/" + project,
      audience: project,
      requiredClaims: ["sub", "iat", "exp", "auth_time"],
    });
    const now = Math.floor(Date.now() / 1000);
    const provider = (
      payload.firebase as { sign_in_provider?: string } | undefined
    )?.sign_in_provider;
    if (
      typeof protectedHeader.kid !== "string" ||
      !protectedHeader.kid ||
      payload.aud !== project ||
      typeof payload.sub !== "string" ||
      !payload.sub.trim() ||
      payload.sub.length > 128 ||
      typeof payload.iat !== "number" ||
      payload.iat > now ||
      typeof payload.auth_time !== "number" ||
      payload.auth_time > now ||
      payload.auth_time < 0 ||
      (provider !== "password" && provider !== "google.com")
    )
      throw invalid();
    return "firebase:" + project + ":" + payload.sub;
  } catch (error) {
    if (error instanceof Problem) throw error;
    if (
      error instanceof errors.JOSEError &&
      !(error instanceof errors.JWKSTimeout) &&
      error.code !== "ERR_JOSE_GENERIC"
    )
      throw invalid();
    throw new Problem(503, "Verificación temporalmente indisponible.");
  }
}
