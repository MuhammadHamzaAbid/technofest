import json
import os
import urllib.request

from .models import Profile

# Aliases support deterministic free-text profile tag suggestions. Match scoring
# stays exact and ID-based so the result is easy to explain to judges.
ALIASES = {
    "graphic design": {"graphic design", "photoshop", "adobe photoshop", "illustrator", "adobe illustrator", "canva", "logos", "logo design", "poster design", "visual design", "brand design", "illustration", "digital illustration"},
    "data science": {"data science", "machine learning", "ml", "ai", "artificial intelligence", "deep learning", "data analysis", "python", "python programming", "pandas", "statistics"},
    "web development": {"web development", "frontend development", "frontend", "html", "html & css", "css", "javascript", "typescript", "react", "backend development", "django", "node.js"},
    "ui/ux design": {"ui design", "ux design", "ui/ux", "figma", "wireframing", "prototyping", "user research"},
    "video production": {"video editing", "premiere pro", "davinci resolve", "after effects", "filmmaking", "motion graphics"},
    "digital marketing": {"digital marketing", "social media marketing", "seo", "content marketing", "copywriting", "email marketing", "analytics"},
    "photography": {"photography", "lightroom", "photo editing", "portrait photography"},
    "writing": {"writing", "creative writing", "technical writing", "blogging", "storytelling", "copywriting"},
    "public speaking": {"public speaking", "presentation skills", "communication", "debate", "teaching"},
    "excel & data": {"excel & data", "excel", "microsoft excel", "spreadsheets", "google sheets", "data visualization", "power bi", "tableau"},
    "3d design": {"3d modeling", "blender", "cad", "3d design", "animation", "maya"},
    "entrepreneurship": {"entrepreneurship", "business planning", "startup strategy", "project management", "leadership"},
}


def canonical(skill):
    name = " ".join(skill.lower().replace("_", " ").split())
    for concept, aliases in ALIASES.items():
        if name == concept or name in aliases:
            return concept
    return name


def current_profile(user):
    profile, _ = Profile.objects.get_or_create(user=user, defaults={"display_name": user.get_full_name() or user.username})
    return profile


def scoring(me, other):
    my_offers = set(me.offers.values_list("skill_id", flat=True))
    my_wants = set(me.wants.values_list("skill_id", flat=True))
    their_offers = set(other.offers.values_list("skill_id", flat=True))
    their_wants = set(other.wants.values_list("skill_id", flat=True))
    toward_me = bool(my_wants & their_offers)
    toward_them = bool(their_wants & my_offers)
    mutual = toward_me and toward_them
    one_way = toward_me or toward_them
    same_category = bool(set(me.offers.values_list("skill__category", flat=True)) & set(other.offers.values_list("skill__category", flat=True)))
    base = 100 if mutual else 50 if one_way else 0
    bonus = 10 if same_category and one_way else 0
    return min(base + bonus, 100), mutual


def candidate_rows(me, qs=None):
    qs = qs if qs is not None else Profile.objects.exclude(pk=me.pk).select_related("user")
    rows = []
    for other in qs:
        score, mutual = scoring(me, other)
        rows.append({"profile": other, "score": score, "mutual": mutual,
                     "learn": list(other.offers.select_related("skill").all()),
                     "teach": list(other.wants.select_related("skill").all())})
    return sorted(rows, key=lambda row: (-row["score"], row["profile"].display_name))


def match_copy(me, other, score):
    learn = list(me.wants.filter(skill__offers__profile=other).values_list("skill__name", flat=True).distinct())
    teach = list(me.offers.filter(skill__wants__profile=other).values_list("skill__name", flat=True).distinct())
    if learn and teach:
        why = f"You want to learn {', '.join(learn)}; {other.display_name} wants to learn {', '.join(teach)} from you."
    elif learn:
        why = f"{other.display_name} offers {', '.join(learn)}, which matches what you want to learn."
    elif teach:
        why = f"You can help {other.display_name} learn {', '.join(teach)} with your experience."
    else:
        why = f"{other.display_name} is part of your campus learning community. Add complementary skills to find a direct swap."
    first_session = f"Start with a 30-minute introduction: agree on one small outcome, then practice {learn[0] if learn else 'the skill together'} with a hands-on exercise."
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        return why, first_session, "Why this match works · template plan"
    try:
        prompt = f"Return JSON with keys why and first_session. In why, explain this exact skill fit in one short sentence. In first_session, suggest a practical 30-minute activity. Do not invent facts. Student: {me.display_name}; offers {[x.skill.name for x in me.offers.select_related('skill')]}; wants {[x.skill.name for x in me.wants.select_related('skill')]}. Partner: {other.display_name}; offers {[x.skill.name for x in other.offers.select_related('skill')]}; wants {[x.skill.name for x in other.wants.select_related('skill')]}. Deterministic score: {score}/100."
        payload = json.dumps({"model": "gpt-4o-mini", "messages": [{"role": "user", "content": prompt}], "response_format": {"type": "json_object"}, "temperature": 0.4}).encode()
        req = urllib.request.Request("https://api.openai.com/v1/chat/completions", payload, {"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=5) as response:
            result = json.loads(json.loads(response.read())["choices"][0]["message"]["content"])
        why = str(result.get("why", "")).strip()[:220]
        first_session = str(result.get("first_session", "")).strip()[:240]
        if not why or not first_session:
            raise ValueError("The AI response did not include both required fields")
        return why, first_session, "AI explanation · review together"
    except Exception:
        return why, first_session, "Why this match works · template plan"
