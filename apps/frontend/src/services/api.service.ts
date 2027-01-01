import { validateApiError } from "../modules/user-preference-engine/services/api.validators";

const base = "/api/v1";
export async function request(
  token: string,
  path: string,
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(base + path, {
    headers: {
      Authorization: "Bearer " + token,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined
      ? {}
      : { method: "POST", body: JSON.stringify(body) }),
  });
  const result: unknown = await response.json();
  if (!response.ok) {
    const error = validateApiError(result);
    throw new Error(error.success ? error.data.error : "Request failed");
  }
  return result;
}
