# Decisions

- Product: **SkillSwap** — peer learning through reciprocal skill exchanges, with no money or credits.
- Stack: Django 6 + SQLite backend with React + TypeScript + Vite frontend; Django provides auth, ORM, CSRF, and permission-checked JSON endpoints, while TypeScript powers the interactive client.
- Visual direction: editorial campus-community aesthetic; deep ink, warm paper, bright coral, and mint; DM Sans with serif display accents.
- Navigation: Explore, Your matches, Exchanges, Profile; a compact left rail on desktop and responsive top navigation on mobile.
- Signature: explainable match score (mutual 100, one-way 50, same-category bonus), reciprocal swap diagram, AI-generated session idea with safe template fallback.
- Data: Django users and profiles, normalized skills/categories, offered/wanted joins, and exchange records persisted in SQLite.
