# Frontend architecture (`web/`)

Next.js (App Router, TypeScript) + Tailwind CSS + shadcn/ui. Built by the plan in [superpowers/plans/2026-12-16-aura-frontend.md](../superpowers/plans/2026-12-16-aura-frontend.md) against the design in [the spec](../superpowers/specs/2026-12-16-aura-frontend-design.md) ([ADR 0002](../decisions/0002-nextjs-tailwind-shadcn-frontend.md)).

## Routes

| Route | Screen | Auth |
|---|---|---|
| `/` | Landing (server-rendered, indexable) | public |
| `/login` | Sign in / sign up, demo login | public |
| `/app` | My subjects | required |
| `/app/settings` | Theme, account, delete data | required |
| `/app/subjects/new` | New subject + upload + processing panel | required |
| `/app/subjects/[subjectId]` | Subject page (ranked topics, plan card, needs work) | required |
| `/app/subjects/[subjectId]/files` | Add files later | required |
| `/app/subjects/[subjectId]/plan` | Tonight's plan | required |
| `/app/subjects/[subjectId]/revise` | Revise weak topics | required |
| `/app/subjects/[subjectId]/topics/[topicId]` | Topic page (notes, definitions, past papers, Ask AURA, slide viewer) | required |
| `.../topics/[topicId]/quiz/[quizId]` | Quiz and placement | required |
| `.../topics/[topicId]/written/[writtenId]` | Written question | required |

`/app/*` redirects signed-out visitors to `/login?next=<path>`.

## Source layout

```
src/app/            routes, root layout, providers (theme, React Query, mock boot, auth)
src/lib/learning/   rules.ts, plan.ts, limits.ts: pure, unit-tested
src/lib/api/        types.ts (JSON contract), client.ts (typed fetch), hooks.ts (React Query)
src/lib/auth/       session, demo login, optional Supabase
src/mocks/          MSW handlers, per-user state (localStorage), seed subject, processing simulation
src/components/     ui/ (shadcn), brand/, learning/ (BloomBar, BloomLadder, ConfidenceScale, StatusBadge), subject/, topic/, quiz/, upload/, plan/, landing/, common/
tests/unit, tests/e2e
```

## API client

`src/lib/api/client.ts` exposes a single `api` object with one method per endpoint. It adds `Authorization: Bearer <token>` from `setTokenGetter`, maps non-2xx JSON `{code, message, detail?}` to `ApiError(status, code, message, detail)`, treats 204 as `undefined`, and streams `/topics/:id/ask` through `ReadableStream`, returning the `X-Aura-Source` header. Base URL: `NEXT_PUBLIC_API_BASE_URL` (default `/api`). The exact contract is in [api/contract.md](../api/contract.md).

## Mock API (MSW)

Handlers under `src/mocks/handlers/` implement every endpoint with the same shapes. State is per user in localStorage (in memory under Node tests). Processing is a pure function of elapsed time (`stageAt`), so a reload never loses progress. The mock enforces limits and implements the quiz, placement, written, plan and Ask rules, so the screens and tests exercise real behaviour. Auth tokens `demo.<id>` or a JWT payload `sub` identify the user.

## Learning rules module

`rules.ts` (Bloom levels, confidence, `applyMcqAnswer`, `applyWrittenScore`, `placementLevel`, `topicStatus`), `plan.ts` (`buildPlan`) and `limits.ts` (limits, `checkFile`, friendly messages) are the single source of learning behaviour. The Python backend ports them one to one with the same test cases ([ADR 0008](../decisions/0008-six-bloom-levels-and-learning-rules.md)).

## Theming

Tokens as CSS variables for two themes: Paper & Ink (light) and Night Desk (dark). `next-themes` with `attribute="class"` and `defaultTheme="system"`; the header toggle overrides and is remembered. Fonts through `next/font/google`: Fraunces (display, light), Inter (body), Space Grotesk (display, dark). Components use tokens only, never raw hex. WCAG AA in both themes; status never shown by colour alone.

## State and data fetching

TanStack Query for server state; all progress lives in the API, not component state, so reload mid-quiz resumes on the same question.
