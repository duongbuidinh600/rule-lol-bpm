import type { SupabaseClient } from "@supabase/supabase-js";
import type { Roster } from "@/lib/domain/types";
import { normalizeKey, parseMemberEditFields } from "@/lib/domain/validators";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";
import type { UpdateMemberProfileInput } from "@/lib/ports/store";
import { isPostgrestConflict, mapPostgrestError } from "./errors";
import { hydrateRoster, toNullableUuid } from "./mappers";
import type {
  PlayerAccountRow,
  PlayerRow,
  RosterMetaRow,
  UnassignedAccountRow,
} from "./rows";
import { checked } from "./query";

export async function getRoster(client: SupabaseClient): Promise<Roster> {
  const [metaRes, playersRes, accountsRes, unassignedRes] = await Promise.all([
    client
      .from("roster_meta")
      .select("id, revision, updated_at")
      .eq("id", 1)
      .maybeSingle(),
    client
      .from("players")
      .select(
        "id, name, source_name, tag, tag_key, roles, estimated_rank, archived, sort_order, updated_at, updated_by",
      )
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    client
      .from("player_accounts")
      .select("player_id, riot_id, riot_id_key, position")
      .order("player_id", { ascending: true })
      .order("position", { ascending: true }),
    client
      .from("unassigned_accounts")
      .select("riot_id_key, riot_id, created_at")
      .order("created_at", { ascending: true })
      .order("riot_id", { ascending: true }),
  ]);

  if (metaRes.error) throw mapPostgrestError(metaRes.error);
  if (playersRes.error) throw mapPostgrestError(playersRes.error);
  if (accountsRes.error) throw mapPostgrestError(accountsRes.error);
  if (unassignedRes.error) throw mapPostgrestError(unassignedRes.error);

  return hydrateRoster(
    (metaRes.data as RosterMetaRow | null) ?? null,
    (playersRes.data as PlayerRow[]) ?? [],
    (accountsRes.data as PlayerAccountRow[]) ?? [],
    (unassignedRes.data as UnassignedAccountRow[]) ?? [],
  );
}

export async function updateMemberProfile(
  client: SupabaseClient,
  input: UpdateMemberProfileInput,
  adminUserId: string,
): Promise<Roster> {
  if (!Number.isSafeInteger(input.revision) || input.revision < 0) {
    const freshRoster = await getRoster(client);
    throw new StoreConflictError(
      "Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.",
      { roster: freshRoster, revision: freshRoster.revision },
    );
  }

  if (typeof input.id !== "string" || !input.id.trim()) {
    throw new StoreValidationError("Hồ sơ này không thể chỉnh sửa.");
  }
  const fields = checked(parseMemberEditFields(input));

  const { error } = await client.rpc("update_player_profile", {
    p_player_id: input.id,
    p_expected_revision: input.revision,
    p_tag: fields.tag,
    p_tag_key: fields.tag ? normalizeKey(fields.tag) : null,
    p_accounts: fields.accounts,
    p_account_keys: fields.accounts.map(normalizeKey),
    p_update_estimated_rank: fields.hasEstimatedRank,
    p_estimated_rank: fields.hasEstimatedRank ? fields.estimatedRank : null,
    p_admin_user_id: toNullableUuid(adminUserId),
  });

  if (error) {
    if (isPostgrestConflict(error)) {
      const freshRoster = await getRoster(client);
      throw mapPostgrestError(error, {
        roster: freshRoster,
        revision: freshRoster.revision,
      });
    }
    throw mapPostgrestError(error);
  }

  return getRoster(client);
}
