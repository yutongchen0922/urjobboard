import { getProfile } from "@/db";
import { aiConfigured } from "@/lib/ai";
import { ProfileForm } from "@/components/ProfileForm";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const p = await getProfile();
  return (
    <main className="mx-auto max-w-[820px] px-5 pb-24 pt-8 sm:px-8">
      <h1 className="display text-[24px]">Your profile</h1>
      <p className="mt-3 max-w-[60ch] text-[15px] text-mute">Scores update as soon as you save. Your resume is only used if you ask Claude for a read or a draft. Everything is stored in your own database.</p>
      <ProfileForm
        aiReady={aiConfigured()}
        initial={{ roles: p.roles, preferredLocations: p.preferredLocations, okLocations: p.okLocations, years: p.years, minPay: p.minPay, needsVisa: p.needsVisa, workStyle: p.workStyle, portfolio: p.portfolio, resume: p.resume }}
      />
    </main>
  );
}
