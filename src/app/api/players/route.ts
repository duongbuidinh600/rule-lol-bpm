import { revalidatePath } from "next/cache";
import { handleAdminMutation, storeErrorResponse } from "@/lib/http/admin-mutation";
import { noStoreJson } from "@/lib/http/guards";
import type { UpdateMemberProfileInput } from "@/lib/ports/store";
import { getStore } from "@/lib/runtime/services";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return noStoreJson(await getStore().getRoster());
  } catch (error) {
    return storeErrorResponse(error);
  }
}

export async function PUT(req: Request) {
  return handleAdminMutation(req, async (body, admin) => {
    // The Store validates every field of the body before it writes anything.
    const roster = await getStore().updateMemberProfile(
      body as unknown as UpdateMemberProfileInput,
      admin.userId,
    );
    // Member names and tags appear on every public page.
    revalidatePath("/", "layout");
    return noStoreJson(roster);
  });
}
