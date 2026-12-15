# SkillSwap

SkillSwap is a non-monetary campus marketplace where students teach skills they know and learn skills they want. Profiles, skill discovery, explainable matching, and exchange requests turn peer knowledge into a practical learning community.

> No money changes hands. Just curiosity.

## Product video

**24-second product showcase:** a silent feature preview covering profiles, the skill catalog, a mutual match, an exchange invitation, the session plan, and exchange tracking.

[![SkillSwap product video poster](docs/media/skillswap-showcase.jpg)](https://raw.githubusercontent.com/MuhammadHamzaAbid/technofest/master/docs/media/skillswap-showcase.mp4)

[Watch or download the MP4](https://raw.githubusercontent.com/MuhammadHamzaAbid/technofest/master/docs/media/skillswap-showcase.mp4)

### Final two-minute live demo recording

_Placeholder: add the hosted video URL and its direct MP4 download link after recording the full walkthrough._

- Watch: `ADD_PUBLIC_VIDEO_URL`
- Download: `ADD_DIRECT_MP4_DOWNLOAD_URL`

The product showcase above is not a substitute for the full live demo walkthrough.

## Features

- **Student profiles:** edit your name, university, bio, skills you can teach, and skills you want to learn.
- **Skill marketplace:** browse student profiles and their offered skills from a 147-skill catalog.
- **Search and filtering:** find people by name, skill, bio, or skill category.
- **Deterministic skill matching:** mutual exact-skill exchanges score 100; one-way matches score 50; shared teaching categories add 10 points, capped at 100. Results rank by score.
- **Swap Match:** view the skills crossing between two students, the score, and a short explanation with a first-session suggestion.
- **AI with fallback:** when `OPENAI_API_KEY` is set, the match explanation and first-session activity can be written by OpenAI. Missing keys, timeouts, or malformed responses use local templates instead. Matching scores never depend on AI.
- **Skill tag suggestions:** describe a skill in your own words to get deterministic suggestions from the local catalog.
- **Exchange requests:** send a personalized editable invitation; only the recipient can accept or reject.
- **Exchange dashboard:** track pending, accepted, rejected, and completed exchanges. Only exchange participants can mark an accepted exchange complete.
- **Responsive UI:** public product landing page plus responsive profile, discovery, match, and exchange screens.
- **No payments:** the exchange is skills for skills. There are no payments, credits, or coins.

## Tech stack

- React + TypeScript + Vite frontend
- Django JSON API, authentication, CSRF protection, and permission checks
- SQLite persistence through Django ORM and migrations
- Optional OpenAI Chat Completions API for the match explanation and first-session idea only

## Run locally

Requirements: Python 3.12+ and Node.js 20+.

1. Create and activate a virtual environment, then install Python dependencies:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. Install frontend dependencies:

   ```powershell
   npm install
   ```

3. Copy `.env.example` to `.env` for local configuration. `OPENAI_API_KEY` is optional; never commit `.env` or any key.

4. Create the database, load the demo students, and build the frontend:

   ```powershell
   python manage.py migrate
   python manage.py seed_demo
   npm run build
   ```

5. Start the app and open [http://127.0.0.1:8000](http://127.0.0.1:8000):

   ```powershell
   python manage.py runserver
   ```

For frontend hot reload, run `npm run dev` in another terminal and open [http://127.0.0.1:5173](http://127.0.0.1:5173).

The checked-in Django fallback key is for local demos only. Set `DJANGO_SECRET_KEY` to a private value for deployment. SQLite database files and `.env` are ignored by Git.

To add the 147 catalog skills to an existing database without refreshing demo profiles, run:

```powershell
python manage.py seed_demo --skills-only
```

## Demo accounts

All seeded demo accounts use password `skillswap123`.

| Student | Login | Offers | Wants |
|---|---|---|---|
| Ayesha (Student A) | `student_a` | Graphic Design, Canva, Illustrator | Python Programming |
| Hamza (Student B) | `student_b` | Python Programming, Data Analysis | Graphic Design |
| Other students | `sana`, `bilal`, `noor`, `zain`, `hiba`, `usman`, `maham`, `daniyal` | Multiple campus skills | Complementary skills |

The seeded Ayesha/Hamza pair is a mutual exact-skill match: Ayesha teaches Graphic Design, Hamza teaches Python Programming. Seeded exchanges also cover pending, accepted, and completed states.

## Two-minute demo flow

1. Open the landing page and explain the non-monetary, student-to-student exchange.
2. Sign in as `student_a`; show Ayesha’s offered skills and her Python learning goal.
3. Open **Your matches**, choose Hamza, and point out the 100 mutual score and the crossing skills in **Swap Match**.
4. Show the match explanation and first-session idea, then send the editable invitation.
5. Log out and sign in as `student_b`; accept the incoming request.
6. Mark the accepted exchange complete and show the dashboard’s pending, accepted, and completed counts.
7. Use **Discover skills** to search and filter by category; finish by showing the profile skill catalog.

## Judge questions

- **How does matching work?** The server compares selected skill IDs in both directions. Mutual matches score 100, one-way matches 50, and shared offer categories add 10 points up to 100. Candidates sort by score.
- **What does AI do?** If an OpenAI key is configured, it writes the “why you match” explanation and a first-session activity. Local text is used if the key is missing or the request fails. AI does not calculate scores.
- **How is it built?** React and TypeScript call a Django JSON API. Django handles sessions, CSRF, validation, authorization, ORM persistence, and SQLite migrations.
- **What comes next?** Scheduling exchanges and collecting peer feedback after the core flow is validated with students.

## Security and submission notes

- `.env`, SQLite database files, and local virtual environments are excluded by `.gitignore`.
- `.env.example` contains configuration names and safe empty placeholders, not real credentials.
- API endpoints require login where appropriate; exchange state changes enforce receiver/participant permissions.
- Demo passwords are for the local seeded dataset only. Change or remove them before a public production deployment.
