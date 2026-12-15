import json
from functools import wraps
from django.contrib.auth import authenticate, login, logout
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from .models import Exchange, Profile, Skill, SkillOffer, SkillWant
from .matching import current_profile, candidate_rows, scoring, match_copy, ALIASES, canonical


def body(request):
    try: return json.loads(request.body or b"{}")
    except (ValueError, TypeError): return None


def fail(message, status=400): return JsonResponse({"error": message}, status=status)


def api_auth(view):
    @wraps(view)
    def guarded(request, *args, **kwargs):
        if not request.user.is_authenticated: return fail("Please log in to continue.", 401)
        return view(request, *args, **kwargs)
    return guarded


def person_data(p, me=None):
    result = {"id": p.id, "name": p.display_name, "username": p.user.username,
        "university": p.university, "bio": p.bio,
        "offers": [{"id": x.skill_id, "name": x.skill.name, "category": x.skill.category} for x in p.offers.select_related("skill")],
        "wants": [{"id": x.skill_id, "name": x.skill.name, "category": x.skill.category} for x in p.wants.select_related("skill")]}
    if me:
        result["score"], result["mutual"] = scoring(me, p)
        offered = list(p.offers.select_related("skill"))
        wanted = list(me.wants.select_related("skill"))
        mine = list(me.offers.select_related("skill"))
        theirs = list(p.wants.select_related("skill"))
        learned = next(((a.skill.name, b.skill.name) for a in offered for b in wanted if a.skill_id == b.skill_id), None)
        taught = next(((a.skill.name, b.skill.name) for a in mine for b in theirs if a.skill_id == b.skill_id), None)
        if learned and taught: reason = f"They offer {learned[0]}, which you want to learn, and want your {taught[0]} experience."
        elif learned: reason = f"Their {learned[0]} matches the {learned[1]} you want to learn."
        elif taught: reason = f"You can share {taught[0]}, a skill they want to learn."
        else: reason = "Explore their profile for interests that could complement yours."
        result["matchReason"] = reason
    return result


def exchange_data(item, me):
    outgoing = item.sender_id == me.id
    other = item.receiver if outgoing else item.sender
    return {"id": item.id, "other": other.display_name, "otherId": other.id, "otherInitial": other.display_name[:1],
        "iTeach": item.sender_teaches.name if outgoing else item.receiver_teaches.name,
        "iLearn": item.receiver_teaches.name if outgoing else item.sender_teaches.name,
        "status": item.status, "incoming": not outgoing, "date": item.created_at.isoformat(), "message": item.message}


@ensure_csrf_cookie
@require_GET
def frontend(request):
    return render(request, "spa.html")


@ensure_csrf_cookie
@require_GET
def csrf(request):
    return JsonResponse({"ready": True})


@require_GET
def session(request):
    if not request.user.is_authenticated:
        return JsonResponse({"authenticated": False})
    me = current_profile(request.user)
    return JsonResponse({"authenticated": True, "profile": person_data(me)})


@require_POST
def login_view(request):
    data = body(request)
    if data is None: return fail("Please send valid form data.")
    user = authenticate(request, username=data.get("username", ""), password=data.get("password", ""))
    if user is None: return fail("That username and password did not match.", 401)
    login(request, user)
    return JsonResponse({"authenticated": True, "profile": person_data(current_profile(user))})


@require_POST
def signup_view(request):
    from django.contrib.auth.models import User
    data = body(request)
    if data is None: return fail("Please send valid form data.")
    username = str(data.get("username", "")).strip()
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip()
    password = str(data.get("password", ""))
    if len(username) < 3 or len(username) > 150 or len(name) < 2 or len(name) > 80 or len(password) < 8: return fail("Add a name, a username (3–150 characters), and a password (8+ characters).")
    from django.core.exceptions import ValidationError
    from django.core.validators import validate_email
    from django.contrib.auth.password_validation import validate_password
    try:
        validate_email(email)
        validate_password(password)
    except ValidationError as exc:
        return fail(" ".join(exc.messages))
    if User.objects.filter(username__iexact=username).exists(): return fail("That username is already in use.", 409)
    user = User.objects.create_user(username=username, email=email, password=password)
    Profile.objects.create(user=user, display_name=name)
    login(request, user)
    return JsonResponse({"authenticated": True, "profile": person_data(user.profile)}, status=201)


@api_auth
@require_GET
def skills_view(request):
    return JsonResponse({"skills": [{"id": s.id, "name": s.name, "category": s.category} for s in Skill.objects.all()]})


@api_auth
@require_POST
def skill_suggest_view(request):
    data = body(request)
    phrase = str((data or {}).get("text", "")).strip().lower()
    if not phrase or len(phrase) > 300: return fail("Describe a skill in 1–300 characters.")
    # Map free text and common abbreviations onto the shared skill vocabulary.
    matched = set()
    for concept, aliases in ALIASES.items():
        if any(alias in phrase for alias in aliases):
            matched.add(concept)
    catalog = list(Skill.objects.all())
    results = [skill for skill in catalog if canonical(skill.name) in matched]
    if not results:
        words = {w for w in phrase.replace("/", " ").replace(",", " ").split() if len(w) > 3}
        results = [skill for skill in catalog if any(w in skill.name.lower() for w in words)][:5]
    return JsonResponse({"skills": [{"id": x.id, "name": x.name, "category": x.category} for x in results[:8]], "note": "Suggested tags from your description — choose the ones that fit."})


@api_auth
@require_POST
def bio_suggest_view(request):
    data = body(request)
    offers = Skill.objects.filter(id__in=(data or {}).get("offered", [])).values_list("name", flat=True)[:5]
    wants = Skill.objects.filter(id__in=(data or {}).get("wanted", [])).values_list("name", flat=True)[:4]
    if not offers: return fail("Pick at least one skill you can teach first.")
    bio = f"I enjoy sharing {', '.join(offers)} through practical, friendly sessions. I’m currently exploring {', '.join(wants) if wants else 'new ideas'} and would love to learn together."
    return JsonResponse({"bio": bio[:240]})


@api_auth
def profile_view(request):
    me = current_profile(request.user)
    if request.method == "GET": return JsonResponse({"profile": person_data(me)})
    if request.method != "PUT": return fail("Use GET or PUT.", 405)
    data = body(request)
    if data is None: return fail("Please send valid form data.")
    name, university, bio = [str(data.get(k, "")).strip() for k in ("name", "university", "bio")]
    offered, wanted = data.get("offered", []), data.get("wanted", [])
    if len(name) < 2 or len(name) > 80: return fail("Your display name must be 2–80 characters.")
    if not isinstance(offered, list) or not isinstance(wanted, list): return fail("Choose skills from the list.")
    if len(offered) > 12 or len(wanted) > 12: return fail("Choose up to twelve skills in each list.")
    available = set(Skill.objects.filter(id__in=offered + wanted).values_list("id", flat=True))
    if available != set(offered + wanted): return fail("One of those skills is unavailable. Refresh and try again.")
    me.display_name, me.university, me.bio = name, university[:120], bio[:240]
    me.save(update_fields=["display_name", "university", "bio"])
    SkillOffer.objects.filter(profile=me).exclude(skill_id__in=offered).delete()
    SkillWant.objects.filter(profile=me).exclude(skill_id__in=wanted).delete()
    for skill_id in offered: SkillOffer.objects.get_or_create(profile=me, skill_id=skill_id)
    for skill_id in wanted: SkillWant.objects.get_or_create(profile=me, skill_id=skill_id)
    return JsonResponse({"profile": person_data(me)})


@api_auth
@require_GET
def people_view(request):
    me = current_profile(request.user)
    query = request.GET.get("q", "").strip()
    category = request.GET.get("category", "").strip()
    qs = Profile.objects.exclude(pk=me.pk).select_related("user").prefetch_related("offers__skill", "wants__skill")
    if query: qs = qs.filter(Q(display_name__icontains=query) | Q(offers__skill__name__icontains=query) | Q(wants__skill__name__icontains=query) | Q(bio__icontains=query)).distinct()
    if category: qs = qs.filter(offers__skill__category=category).distinct()
    data = [{**person_data(row["profile"], me), "mutual": row["mutual"]} for row in candidate_rows(me, qs)]
    return JsonResponse({"people": data, "categories": list(Skill.objects.values_list("category", flat=True).distinct().order_by("category"))})


@api_auth
@require_GET
def person_view(request, profile_id):
    me = current_profile(request.user)
    other = get_object_or_404(Profile.objects.select_related("user"), pk=profile_id)
    if other.id == me.id: return fail("You cannot swap with yourself.", 400)
    score, mutual = scoring(me, other)
    explanation, first_session, label = match_copy(me, other, score)
    learn = list(me.wants.filter(skill__offers__profile=other).values_list("skill__name", flat=True).distinct())
    teach = list(me.offers.filter(skill__wants__profile=other).values_list("skill__name", flat=True).distinct())
    draft = f"Hi {other.display_name.split()[0]}, I noticed you’re interested in {', '.join(teach) or 'learning new skills'}. I can share {', '.join(teach) or 'my experience'} and would love to learn {', '.join(learn) or 'from your experience'} in return. Would you be up for a friendly skill swap?"
    return JsonResponse({"person": person_data(other, me), "score": score, "mutual": mutual, "explanation": explanation, "explanationLabel": label, "firstSession": first_session, "requestDraft": draft, "learningPlan": [first_session, f"Session 2 · Practice {learn[0] if learn else 'together'} and exchange feedback.", "Session 3 · Build a small project using both skills, then choose what to learn next."]})


@api_auth
@require_POST
def exchange_create_view(request, data=None):
    me = current_profile(request.user)
    data = data if data is not None else body(request)
    if not data: return fail("Choose a student to swap with.")
    other = get_object_or_404(Profile, pk=data.get("personId"))
    if me.id == other.id: return fail("You cannot request yourself.")
    score, mutual = scoring(me, other)
    if not mutual: return fail("This is a partial match. Add complementary skills to propose a full exchange.")
    from_me = me.offers.filter(skill__wants__profile=other).select_related("skill").first()
    from_them = me.wants.filter(skill__offers__profile=other).select_related("skill").first()
    if not from_them or not from_me: return fail("A complete swap needs one skill each person wants to learn.")
    active = Exchange.objects.filter(Q(sender=me, receiver=other) | Q(sender=other, receiver=me), status__in=[Exchange.PENDING, Exchange.ACCEPTED]).exists()
    if active: return fail("There is already an active request with this student.", 409)
    item = Exchange.objects.create(sender=me, receiver=other, sender_teaches=from_me.skill, receiver_teaches=from_them.skill, message=str(data.get("message", ""))[:500])
    return JsonResponse({"exchange": exchange_data(item, me)}, status=201)


@api_auth
@require_GET
def exchanges_view(request):
    me = current_profile(request.user)
    qs = Exchange.objects.filter(Q(sender=me) | Q(receiver=me)).select_related("sender", "receiver", "sender_teaches", "receiver_teaches")
    state = request.GET.get("status", "all")
    if state != "all": qs = qs.filter(status=state)
    return JsonResponse({"exchanges": [exchange_data(item, me) for item in qs], "counts": {s: Exchange.objects.filter(Q(sender=me)|Q(receiver=me), status=s).count() for s in [Exchange.PENDING, Exchange.ACCEPTED, Exchange.COMPLETED]}})


@api_auth
@require_POST
def exchange_action_view(request, exchange_id, action):
    me = current_profile(request.user)
    item = get_object_or_404(Exchange, pk=exchange_id)
    if action in ("accept", "reject"):
        if item.receiver_id != me.id or item.status != Exchange.PENDING: return fail("Only the recipient can respond to a pending request.", 403)
        item.status = Exchange.ACCEPTED if action == "accept" else Exchange.REJECTED
    elif action == "complete":
        if me.id not in (item.sender_id, item.receiver_id) or item.status != Exchange.ACCEPTED: return fail("Only participants can complete an accepted exchange.", 403)
        item.status = Exchange.COMPLETED
    else: return fail("Unknown exchange action.", 404)
    item.save(update_fields=["status"])
    return JsonResponse({"exchange": exchange_data(item, me)})


@api_auth
@require_POST
def logout_view(request):
    logout(request)
    return JsonResponse({"authenticated": False})


def dispatch_exchanges(request):
    if request.method == "POST": return exchange_create_view(request)
    if request.method == "GET": return exchanges_view(request)
    return fail("Use GET or POST.", 405)
