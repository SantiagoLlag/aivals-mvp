import { FLAGS } from "@/lib/flags";
import NewProcessForm from "./NewProcessForm";
import { requireRecruiterPage } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function NewProcess() {
  await requireRecruiterPage("/proceso/new");
  return <NewProcessForm linkedinImport={FLAGS.linkedinImport} />;
}
