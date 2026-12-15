# SkillSwap

SkillSwap is a non-monetary campus marketplace for students to teach skills they know and learn skills they want. The app uses Django authentication, permission-checked exchange requests, and SQLite persistence. Matching is deterministic and explainable; a short AI-written match note is optional and gracefully falls back to local copy.

## Run locally

1. Install Python 3.12+ and Node.js 20+.
2. Create and activate a virtual environment, then install dependencies:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
3. Install frontend packages:

   ```powershell
   npm install
   ```
4. Copy `.env.example` to `.env` if you want local configuration overrides.
5. Create the database and demo data:

   ```powershell
   python manage.py migrate
   python manage.py seed_demo
   npm run build
   python manage.py runserver
   ```
6. Open http://127.0.0.1:8000. For frontend hot reload, run `npm run dev` in another terminal and open http://127.0.0.1:5173.

For local AI match explanations, set `OPENAI_API_KEY` in the environment (optional). If it is missing or the API fails, the app uses a built-in session-plan fallback. Set `DJANGO_SECRET_KEY` before deploying; the checked-in fallback key is for local demo use only.

## Demo accounts

All seeded accounts use password `skillswap123`.

| Account | Login | Offers | Wants |
|---|---|---|---|
| Student A | `student_a` | Graphic Design, Canva, Illustrator | Python Programming |
| Student B | `student_b` | Python Programming, Data Analysis | Graphic Design |
| Other students | `sana`, `bilal`, `noor`, `zain`, `hiba`, `usman`, `maham`, `daniyal` | Multiple campus skills | Complementary skills |

Seed records include pending, accepted, and completed exchanges. Student A and Student B form the required mutual match.

## Two-minute demo

1. Sign in as `student_a`; point out the purpose statement and the skills Ayesha can teach and wants to learn.
2. Open **Your matches** and choose Hamza: the score is computed from the reciprocal Graphic Design ↔ Python fit.
3. Show the crossing-skill view and session idea, then send the invitation.
4. Log out and sign in as `student_b`; open **Exchanges** and accept the incoming request.
5. Mark the exchange complete and show the dashboard counts and completed tab.
6. Use **Discover skills** to search by skill and filter by category; open **Your profile** to edit skill choices.

## Judge questions

- **How matching works:** the server compares skill IDs; mutual need scores 100, one-way 50, with a same-category bonus up to a 100 point cap.
- **What AI does:** it writes a short match explanation and first-session idea. If there is no OpenAI key or the API fails, a template response appears instead.
- **How it is built:** React + TypeScript + Vite client; Django session auth, CSRF-protected JSON API, permission checks, and SQLite persistence.
- **What comes next:** skill normalization, scheduling, notifications, and optional peer feedback.

## Features

- Create an account and edit profile, offered skills, and desired skills.
- Browse students, search people and skills, and filter by skill category.
- View explainable match scores: mutual fit 100; one-way interest 50; same-field bonus +10 (capped at 100).
- See a visual two-way Swap Match with an optional AI session suggestion and offline fallback.
- Send requests; only recipients can accept or decline; only participants can complete accepted exchanges.
- Track pending, accepted, rejected, and completed exchange states.

No payments, credits, or money are part of the product. SQLite database files and secrets are ignored by Git.
