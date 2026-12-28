import { getProfile } from "@/db";
import { ProfileForm } from "@/components/ProfileForm";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const p = await getProfile();
  return (
    <main className="mx-auto max-w-[820px] px-5 pb-24 pt-10 sm:px-8 md:pt-16">
      <h1 className="display text-[40px] sm:text-[48px]">Your profile</h1>
      <p className="mt-3 max-w-[60ch] text-[17px] text-mute">Rule checks use this the moment you save. Claude reads it, with your resume, when it scores roles and drafts answers. It's stored only in your own database.</p>
      <ProfileForm
        initial={{ roles: p.roles, preferredLocations: p.preferredLocations, okLocations: p.okLocations, years: p.years, minPay: p.minPay, needsVisa: p.needsVisa, workStyle: p.workStyle, portfolio: p.portfolio, resume: p.resume }}
      />
    </main>
  );
}
