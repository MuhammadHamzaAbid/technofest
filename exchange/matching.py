import json
import math
import os
import urllib.request
from .models import Exchange, Profile

_embedding_cache = {}

# Canonical concept groups let short forms and adjacent tools participate in
# matching even when students describe the same ability differently.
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


def profile_skill_sets(profile):
    offers = {canonical(name) for name in profile.offers.values_list("skill__name", flat=True)}
    wants = {canonical(name) for name in profile.wants.values_list("skill__name", flat=True)}
    return offers, wants


def prime_semantic_embeddings(profiles):
    """Batch optional OpenAI embeddings; curated aliases work without a key."""
    key = os.environ.get("OPENAI_API_KEY")
    if not key: return
    names = set()
    for profile in profiles:
        names.update(profile.offers.values_list("skill__name", flat=True))
        names.update(profile.wants.values_list("skill__name", flat=True))
    missing = sorted(name for name in names if name.lower() not in _embedding_cache)
    if not missing: return
    try:
        payload=json.dumps({"model":"text-embedding-3-small","input":missing}).encode()
        req=urllib.request.Request("https://api.openai.com/v1/embeddings",payload,{"Authorization":f"Bearer {key}","Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=5) as res: rows=json.loads(res.read())["data"]
        for row in rows: _embedding_cache[missing[row["index"]].lower()]=row["embedding"]
    except Exception:
        return


def related(left, right):
    if canonical(left) == canonical(right): return True
    a, b = _embedding_cache.get(left.lower()), _embedding_cache.get(right.lower())
    if not a or not b: return False
    dot=sum(x*y for x,y in zip(a,b)); na=math.sqrt(sum(x*x for x in a)); nb=math.sqrt(sum(x*x for x in b))
    return bool(na and nb and dot/(na*nb) >= 0.78)


def current_profile(user):
    profile, _ = Profile.objects.get_or_create(user=user, defaults={"display_name": user.get_full_name() or user.username})
    return profile


def scoring(me, other):
    my_offer_ids = set(me.offers.values_list("skill_id", flat=True))
    my_want_ids = set(me.wants.values_list("skill_id", flat=True))
    their_offer_ids = set(other.offers.values_list("skill_id", flat=True))
    their_want_ids = set(other.wants.values_list("skill_id", flat=True))
    my_offers = list(me.offers.select_related("skill").values_list("skill__name", flat=True))
    my_wants = list(me.wants.select_related("skill").values_list("skill__name", flat=True))
    their_offers = list(other.offers.select_related("skill").values_list("skill__name", flat=True))
    their_wants = list(other.wants.select_related("skill").values_list("skill__name", flat=True))
    fit_toward_me = any(related(w, offer) for w in my_wants for offer in their_offers)
    fit_toward_them = any(related(w, offer) for w in their_wants for offer in my_offers)
    mutual = fit_toward_me and fit_toward_them
    one_way = fit_toward_me or fit_toward_them
    same_category = bool(set(me.offers.values_list("skill__category", flat=True)) & set(other.offers.values_list("skill__category", flat=True)))
    exact_mutual = bool(my_want_ids & their_offer_ids) and bool(their_want_ids & my_offer_ids)
    score = (100 if exact_mutual else 92 if mutual else 55 if one_way else 0) + (5 if same_category and (mutual or one_way) and not mutual else 0)
    return min(score, 100), mutual


def candidate_rows(me, qs=None):
    qs = qs if qs is not None else Profile.objects.exclude(pk=me.pk).select_related("user")
    qs = list(qs)
    prime_semantic_embeddings([me, *qs])
    rows = []
    for other in qs:
        score, mutual = scoring(me, other)
        rows.append({"profile": other, "score": score, "mutual": mutual,
                     "learn": list(other.offers.select_related("skill").all()),
                     "teach": list(other.wants.select_related("skill").all())})
    return sorted(rows, key=lambda row: (-row["score"], row["profile"].display_name))


def match_copy(me, other, score):
    me_offers, me_wants = profile_skill_sets(me)
    their_offers, their_wants = profile_skill_sets(other)
    learn = me_wants & their_offers
    teach = me_offers & their_wants
    if learn and teach:
        summary = f"You want to learn {', '.join(sorted(learn))}; {other.display_name} wants to learn {', '.join(sorted(teach))} from you."
    elif learn:
        summary = f"{other.display_name}'s {', '.join(sorted(learn))} experience connects to what you want to learn."
    elif teach:
        summary = f"You can help {other.display_name} learn {', '.join(sorted(teach))} with your experience."
    else:
        summary = f"You and {other.display_name} share interests that could spark a useful learning exchange."
    fallback = f"{summary} Compare goals, then plan a short hands-on session together."
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        return fallback, "A practical first-session idea"
    try:
        payload = json.dumps({"model": "gpt-4o-mini", "messages": [{"role": "user", "content": f"In at most 65 words, explain this reciprocal university skill exchange and suggest a 30-minute first session. Student: {me.display_name}, offers {[x.skill.name for x in me.offers.select_related('skill')]}, wants {[x.skill.name for x in me.wants.select_related('skill')]}. Partner: {other.display_name}, offers {[x.skill.name for x in other.offers.select_related('skill')]}, wants {[x.skill.name for x in other.wants.select_related('skill')]}. Score {score}/100. No money."}], "temperature": 0.5}).encode()
        req = urllib.request.Request("https://api.openai.com/v1/chat/completions", payload, {"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=5) as res:
            data = json.loads(res.read())
        return data["choices"][0]["message"]["content"], "AI suggested · review together"
    except Exception:
        return fallback, "A practical first-session idea"
