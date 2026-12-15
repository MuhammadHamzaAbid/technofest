# SkillSwap: 2-Hour Execution Plan

AIRICE '26 Vibe Coding Challenge | Individual | 120 minutes | Personal laptop

Priority order (unchanged, used for every trade-off):
1. UI/UX and visuals
2. Innovation
3. Problem alignment
4. Working core functionality
5. Technical credibility
6. Polished demo

The 7 mandatory features are a pass/fail checklist inside P0.

---

## 0. Before the clock starts (do now)

- [ ] Laptop charged, charger packed
- [ ] Logged into: AI coding tool, GitHub, OpenAI (API key ready, never committed)
- [ ] Screen recorder installed and tested (OBS or built-in)
- [ ] Master prompt saved in a text file, ready to paste
- [ ] Create a NEW empty repo during the contest (no pre-built code)

---

## 1. Timeline

| Minutes | Phase | Goal | Done when |
|---|---|---|---|
| 0-5 | Setup | New repo, add AGENTS.md + DECISIONS.md, paste master prompt | AI confirms it read the rules |
| 5-15 | Design | Name, palette, type, screens, data model, stack | Decisions logged in DECISIONS.md |
| 15-75 | Build P0 | All 7 mandatory features working, UI built alongside | Checklist below fully ticked |
| 75-100 | Build P1 | Swap Match view, AI explanation + fallback, UI polish | Demo scenario looks impressive |
| 100-110 | QA | Full flow test, secrets check, bug fixes | No crashes in the demo path |
| 110-120 | Ship | README, GitHub push, demo video | Repo link + video ready |

If you fall behind: shorten P1, never QA or Ship.

---

## 2. Milestones (run the app after each one)

| # | Milestone | Acceptance check |
|---|---|---|
| M1 | Scaffold, models, seed data | **Verified** — migrations and seed command ran; 10 demo students configured |
| M2 | Auth + profile + skills | **Verified by tests** — signup/login, profile editing, expanded skill selection |
| M3 | Marketplace + search/filter | **Verified by tests** — catalog suggestions and skill/category search |
| M4 | Matching + recommended | **Verified by tests** — exact reciprocal 100 score and lower one-way score |
| M5 | Requests + dashboard | **Verified end to end** — send, receiver accept/reject, participant completion, counts |
| M6 | Swap Match view + AI | **Verified by tests/build** — reciprocal view, session plan, API timeout/missing-key fallback |
| M7 | UI polish + README | **Verified** — frontend typecheck/build and README complete; desktop dashboard reviewed, mobile dashboard visually checked at 403px wide |

---

## 3. Mandatory features checklist (tick during QA)

- [x] 1. Student profile: info + offered + desired skills, editable
- [x] 2. Skill marketplace: browse skills and who offers them
- [x] 3. Search and filter: by skill and category
- [x] 4. Skill matching: complementary partners recommended
- [x] 5. Exchange requests: send, accept, reject
- [x] 6. Dashboard: pending, accepted, completed
- [x] 7. UI: attractive, responsive, easy to use — desktop dashboard and 403px mobile layout visually checked in Chrome device mode

Rulebook extras:
- [x] Real database state, no static or hardcoded screens
- [x] No payments, credits, coins or pricing anywhere
- [x] No secrets in repo (.env ignored, .env.example committed)
- [ ] Built from scratch during the contest

---

## 4. Matching logic (keep it explainable)

- Mutual match (they offer what I want AND I offer what they want): 100
- One-way match (they offer what I want only): 50
- Same-category bonus: +10
- Sort descending, show Perfect or Partial badge

---

## 5. Agent setup (slimmed)

Files created inside the new repo at minute 0-5:
- `AGENTS.md`: priority order, rules, 3 roles (Design, Build, QA)
- `DECISIONS.md`: one line per key decision

Skipped for this contest: MEMORY.md, WORKFLOWS.md, `./references/`, MCP audit, full lint/type gates.

---

## 6. Risks and mitigations

| Risk | Mitigation |
|---|---|
| AI builds a beautiful but shaky app (functionality ranked 4th) | Test the full flow at minute 90, not 110 |
| OpenAI API fails or no key in demo | Template fallback text, tested with key removed |
| Scope creep (chat, ratings, notifications) | P2 only if all of P0 and P1 are done |
| Secrets committed to GitHub | Check `.gitignore` and grep for keys before pushing |
| Judge asks how the code works | Keep code simple; read through matching and request logic once |
| Time runs out before submission | Last 20 minutes are reserved, do not spend earlier |

---

## 7. Final 20 minutes

1. Test the demo flow end to end (below)
2. Grep for secrets, confirm `.gitignore`
3. README: setup steps, demo accounts, feature list
4. `git push`, open the repo link in a private window to confirm judges can access it
5. Record the demo video, upload, test the link

---

## 8. Demo flow (about 2 minutes)

1. Landing page: one sentence on what SkillSwap does
2. Log in as Student A: profile with offered and wanted skills
3. Recommended: Student B appears as a Perfect Match, open Swap Match view with the AI explanation
4. Send exchange request
5. Log in as Student B: accept it
6. Mark exchange completed, show the dashboard tabs
7. Quick search and filter

---

## 9. Judge Q&A (short, honest answers)

- **How does matching work?** Deterministic scoring: mutual complement scores highest, one-way lower, small same-category bonus. One small file.
- **What does the AI do?** Writes the "why you match" explanation and a first-session plan. A template takes over if the API is unavailable.
- **How is it built?** Stack and data model as logged in DECISIONS.md; real database, auth, and permission checks.
- **What's next?** Skill normalization, ratings, scheduling, notifications.

---

## 10. Open decision

Tech stack: decided in the Design phase (minute 5-15). Suggestion: Django + SQLite, since auth, ORM and migrations come built in.
