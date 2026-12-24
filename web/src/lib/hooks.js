import { api } from "./api.js";
import { usePoll } from "./usePoll.js";

/** Dernière mesure de chaque station d'une liste (pour réservoirs, cartes de station…) */
export function useLatest(ids, intervalMs = 5000) {
  const key = ids.join(",");
  return usePoll(async () => {
    const res = await Promise.all(
      ids.map((id) => api.measurements(id, { limit: 1 }).then((r) => [id, r.at(-1) ?? null]).catch(() => [id, null])),
    );
    return Object.fromEntries(res);
  }, [key], intervalMs);
}

/** Petit historique par station (sparklines) */
export function useHistory(ids, limit = 40, intervalMs = 10000) {
  const key = ids.join(",");
  return usePoll(async () => {
    const res = await Promise.all(
      ids.map((id) => api.measurements(id, { limit }).then((r) => [id, r]).catch(() => [id, []])),
    );
    return Object.fromEntries(res);
  }, [key], intervalMs);
}
