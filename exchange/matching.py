import json
import os
import urllib.request
from .models import Exchange, Profile


def current_profile(user):
    profile, _ = Profile.objects.get_or_create(user=user, defaults={"display_name": user.get_full_name() or user.username})
    return profile


def scoring(me, other):
    my_offers = set(me.offers.values_list("skill_id", flat=True))
    my_wants = set(me.wants.values_list("skill_id", flat=True))
    their_offers = set(other.offers.values_list("skill_id", flat=True))
    their_wants = set(other.wants.values_list("skill_id", flat=True))
    mutual = bool(my_wants & their_offers) and bool(their_wants & my_offers)
    one_way = bool(my_wants & their_offers)
    same_category = bool(set(me.offers.values_list("skill__category", flat=True)) & set(other.offers.values_list("skill__category", flat=True)))
    score = (100 if mutual else 50 if one_way else 0) + (10 if same_category and (mutual or one_way) else 0)
    return min(score, 100), mutual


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
    fallback = f"{other.display_name} can help you learn {', '.join(me.wants.values_list('skill__name', flat=True)[:2]) or 'a new skill'}, and you can share {', '.join(me.offers.values_list('skill__name', flat=True)[:2]) or 'your experience'} in return. Start with a 30-minute intro: agree on one small outcome, then trade a short practice session."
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
