import json
from functools import wraps
from django.contrib.auth import authenticate, login, logout
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from .models import Exchange, Profile, Skill, SkillOffer, SkillWant
from .matching import current_profile, candidate_rows, scoring, match_copy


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
    return result


def exchange_data(item, me):
    outgoing = item.sender_id == me.id
    other = item.receiver if outgoing else item.sender
    return {"id": item.id, "other": other.display_name, "otherId": other.id, "otherInitial": other.display_name[:1],
        "iTeach": item.sender_teaches.name if outgoing else item.receiver_teaches.name,
        "iLearn": item.receiver_teaches.name if outgoing else item.sender_teaches.name,
        "status": item.status, "incoming": not outgoing, "date": item.created_at.isoformat()}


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
    if len(offered) > 5 or len(wanted) > 5: return fail("Choose up to five skills in each list.")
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
    explanation, label = match_copy(me, other, score)
    return JsonResponse({"person": person_data(other, me), "score": score, "mutual": mutual, "explanation": explanation, "explanationLabel": label})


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
    shared_to_me = me.wants.filter(skill__offers__profile=other).select_related("skill").first()
    shared_to_them = me.offers.filter(skill__wants__profile=other).select_related("skill").first()
    if not shared_to_me or not shared_to_them: return fail("A complete swap needs one skill each person wants to learn.")
    active = Exchange.objects.filter(Q(sender=me, receiver=other) | Q(sender=other, receiver=me), status__in=[Exchange.PENDING, Exchange.ACCEPTED]).exists()
    if active: return fail("There is already an active request with this student.", 409)
    item = Exchange.objects.create(sender=me, receiver=other, sender_teaches=shared_to_them.skill, receiver_teaches=shared_to_me.skill)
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
