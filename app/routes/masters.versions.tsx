import type { Route } from "./+types/masters.versions"
import type { MasterVersionsApiData } from "../server/data"
import { api } from "../utils/apiClient"
import { getApiErrorCode, type ApiErrorCode } from "../utils/apiErrors"

export type MasterVersionsLoaderData =
  | ({ ok: true } & MasterVersionsApiData)
  | { ok: false; errorCode: ApiErrorCode | undefined }

/** Data-only route used by the detail page's "Other versions" panel. */
export async function clientLoader({
  params,
  request,
}: Route.ClientLoaderArgs): Promise<MasterVersionsLoaderData> {
  const page = new URL(request.url).searchParams.get("page") ?? "1"
  const { data, error } = await api.api
    .masters({ id: params.masterId })
    .versions.get({ query: { page } })

  return data
    ? { ok: true, ...data }
    : { ok: false, errorCode: getApiErrorCode(error.value) }
}
