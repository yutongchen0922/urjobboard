import Anthropic from "@anthropic-ai/sdk";
import type { AiRead, Drafts, Job, Profile } from "@/db/schema";
import { payText } from "./score";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

let client: Anthropic | undefined;
const anthropic = () => (client ??= new Anthropic());

const today = () => new Date().toISOString().slice(0, 10);

function candidate(p: Profile) {
  return {
    targetTitles: p.roles,
    preferredLocations: p.preferredLocations,
    acceptableLocations: p.okLocations,
    yearsExperience: p.years ?? "not given",
    minBaseSalaryUSD: p.minPay ?? "not given",
    needsVisaSponsorship: p.needsVisa,
    workStyle: p.workStyle,
    portfolio: p.portfolio || "not given",
    resume: p.resume ? p.resume.slice(0, 9000) : "not provided",
  };
}

const posting = (j: Job) => ({
  id: j.id,
  company: j.company,
  title: j.title,
  location: j.location,
  workplace: j.workplace || "not stated",
  salary: payText(j) || "not posted",
  yearsMin: j.yearsMin,
  sponsorship: j.sponsorship,
  posted: j.posted,
  description: j.description.slice(0, 5000),
});

/** Forces a single tool call so the answer is always structured JSON. */
async function structured<T>(system: string, user: string, name: string, schema: Record<string, unknown>, maxTokens = 4000, extraTools: Anthropic.Messages.ToolUnion[] = []): Promise<T> {
  const tool: Anthropic.Messages.Tool = { name, description: "Record the result.", input_schema: { type: "object", ...schema } as Anthropic.Messages.Tool.InputSchema };
  const msg = await anthropic().messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: user }],
    tools: [...extraTools, tool],
    tool_choice: extraTools.length ? { type: "auto" } : { type: "tool", name },
  });
  const call = msg.content.find((b): b is Anthropic.Messages.ToolUseBlock => b.type === "tool_use" && b.name === name);
  if (!call) throw new Error("Claude did not return a result.");
  return call.input as T;
}

const strArr = (max: number) => ({ type: "array", items: { type: "string" }, maxItems: max });

/** Scores up to ~8 postings in one call. Returns reads keyed by job id. */
export async function scoreJobs(jobs: Job[], p: Profile): Promise<Map<string, AiRead>> {
  const out = new Map<string, AiRead>();
  for (let i = 0; i < jobs.length; i += 8) {
    const part = jobs.slice(i, i + 8);
    const res = await structured<{ results: (Omit<AiRead, "basis" | "at"> & { id: string })[] }>(
      "You are a candid design-hiring advisor. You score how well each job fits ONE candidate. Be specific and honest, and never invent facts about the candidate. If no resume is given, judge on their stated preferences and say so in the summary.",
      `Today is ${today()}.\nCANDIDATE:\n${JSON.stringify(candidate(p))}\n\nJOBS:\n${JSON.stringify(part.map(posting))}\n\nScore every job for THIS candidate: craft and role match, seniority, domain, location and work style, pay, and stale or ghost-listing risk.`,
      "record_scores",
      {
        properties: {
          results: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                score: { type: "integer", minimum: 0, maximum: 100 },
                summary: { type: "string", description: "One plain sentence verdict." },
                strengths: { ...strArr(3), description: "Short phrases in the candidate's favor." },
                gaps: { ...strArr(3), description: "Short phrases the candidate must address." },
                flags: { ...strArr(3), description: "Short risk notes about the posting." },
                pitch: { type: "string", description: "One sentence on the angle to lead with." },
              },
              required: ["id", "score", "summary", "strengths", "gaps", "flags", "pitch"],
            },
          },
        },
        required: ["results"],
      },
    );
    for (const r of res.results ?? []) {
      if (!part.some((j) => j.id === r.id)) continue;
      out.set(r.id, {
        score: Math.max(0, Math.min(100, Math.round(Number(r.score) || 0))),
        summary: String(r.summary ?? "").slice(0, 400),
        strengths: (r.strengths ?? []).slice(0, 3).map(String),
        gaps: (r.gaps ?? []).slice(0, 3).map(String),
        flags: (r.flags ?? []).slice(0, 3).map(String),
        pitch: String(r.pitch ?? "").slice(0, 400),
        basis: p.resume ? "resume" : "preferences",
        at: today(),
      });
    }
  }
  return out;
}

export async function draftAnswers(j: Job, p: Profile): Promise<Drafts> {
  const r = await structured<Omit<Drafts, "at">>(
    "You write job-application materials. Use ONLY facts from the candidate's resume and profile. Where a concrete example is needed and the resume has none, write a placeholder like [add: a project where you…]. Plain, confident, specific voice. No clichés, no exaggeration.",
    `CANDIDATE:\n${JSON.stringify(candidate(p))}\n\nJOB:\n${JSON.stringify(posting(j))}`,
    "record_drafts",
    {
      properties: {
        whyCompany: { type: "string", description: "2-3 sentences." },
        whyRole: { type: "string", description: "2-3 sentences." },
        coverNote: { type: "string", description: "Under 150 words." },
        resumeTweaks: { ...strArr(4), description: "Bullet rewrites or emphases tailored to this job." },
        portfolioPick: { type: "string", description: "One sentence on which kind of case study to lead with." },
      },
      required: ["whyCompany", "whyRole", "coverNote", "resumeTweaks", "portfolioPick"],
    },
  );
  return { ...r, resumeTweaks: (r.resumeTweaks ?? []).slice(0, 4), at: today() };
}

export type Extracted = {
  company: string;
  title: string;
  location: string;
  workplace: "remote" | "hybrid" | "onsite" | "";
  posted: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  yearsMin: number | null;
  sponsorship: boolean | null;
  description: string;
};

/** Reads a posting from any page's text (Workday, careers sites, pasted text). */
export async function extractPosting(text: string, url?: string): Promise<Extracted> {
  const nullable = (t: string) => ({ type: [t, "null"] });
  const r = await structured<Extracted>(
    "You extract job postings into structured fields. Use null for anything the posting does not state. Never guess.",
    `${url ? `Link: ${url}\n` : ""}POSTING TEXT:\n${text.slice(0, 20000)}`,
    "record_posting",
    {
      properties: {
        company: { type: "string" },
        title: { type: "string" },
        location: { type: "string", description: 'As posted, e.g. "San Francisco, CA or Remote (US)".' },
        workplace: { type: "string", enum: ["remote", "hybrid", "onsite", ""] },
        posted: { ...nullable("string"), description: "YYYY-MM-DD" },
        salaryMin: { ...nullable("integer"), description: "Annual base in USD" },
        salaryMax: { ...nullable("integer"), description: "Annual base in USD" },
        yearsMin: nullable("integer"),
        sponsorship: nullable("boolean"),
        description: { type: "string", description: "Key responsibilities and requirements, 4-8 plain sentences." },
      },
      required: ["company", "title", "location", "workplace", "posted", "salaryMin", "salaryMax", "yearsMin", "sponsorship", "description"],
    },
    3000,
  );
  return r;
}
