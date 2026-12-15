import json
import os
from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from unittest.mock import patch
from exchange.models import Exchange, Profile, Skill, SkillOffer, SkillWant
from exchange.matching import match_copy, scoring


class SkillSwapFlowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.a = User.objects.create_user("student_a", password="skillswap123")
        cls.b = User.objects.create_user("student_b", password="skillswap123")
        cls.pa = Profile.objects.create(user=cls.a, display_name="Ayesha")
        cls.pb = Profile.objects.create(user=cls.b, display_name="Hamza")
        cls.design = Skill.objects.create(name="Graphic Design", category="Design")
        cls.python = Skill.objects.create(name="Python Programming", category="Technology")
        SkillOffer.objects.create(profile=cls.pa, skill=cls.design)
        SkillWant.objects.create(profile=cls.pa, skill=cls.python)
        SkillOffer.objects.create(profile=cls.pb, skill=cls.python)
        SkillWant.objects.create(profile=cls.pb, skill=cls.design)

    def test_login_and_reciprocal_match(self):
        self.assertTrue(self.client.login(username="student_a", password="skillswap123"))
        response = self.client.get(reverse("api_people"))
        self.assertEqual(response.status_code, 200)
        person = response.json()["people"][0]
        self.assertEqual(person["name"], "Hamza")
        self.assertEqual(person["score"], 100)
        self.assertTrue(person["mutual"])

    def test_send_accept_complete_exchange(self):
        self.client.login(username="student_a", password="skillswap123")
        response = self.client.post(reverse("api_exchanges"), data='{"personId": %d}' % self.pb.id, content_type="application/json")
        self.assertEqual(response.status_code, 201)
        exchange = Exchange.objects.get(sender=self.pa, receiver=self.pb)
        self.assertEqual(self.client.get(reverse("api_exchanges")).json()["counts"]["pending"], 1)
        self.client.logout()
        self.client.login(username="student_b", password="skillswap123")
        response = self.client.post(reverse("api_exchange_action", args=[exchange.id, "accept"]), data="{}", content_type="application/json")
        self.assertEqual(response.status_code, 200)
        exchange.refresh_from_db()
        self.assertEqual(exchange.status, Exchange.ACCEPTED)
        self.assertEqual(self.client.get(reverse("api_exchanges") + "?status=accepted").json()["exchanges"][0]["status"], Exchange.ACCEPTED)
        self.client.post(reverse("api_exchange_action", args=[exchange.id, "complete"]), data="{}", content_type="application/json")
        exchange.refresh_from_db()
        self.assertEqual(exchange.status, Exchange.COMPLETED)
        self.assertEqual(self.client.get(reverse("api_exchanges")).json()["counts"]["completed"], 1)

    def test_only_recipient_can_accept_and_no_self_requests(self):
        exchange = Exchange.objects.create(sender=self.pa, receiver=self.pb, sender_teaches=self.design, receiver_teaches=self.python)
        self.client.login(username="student_a", password="skillswap123")
        response = self.client.post(reverse("api_exchange_action", args=[exchange.id, "accept"]), data="{}", content_type="application/json")
        self.assertEqual(response.status_code, 403)
        response = self.client.post(reverse("api_exchange_action", args=[exchange.id, "reject"]), data="{}", content_type="application/json")
        self.assertEqual(response.status_code, 403)
        exchange.refresh_from_db()
        self.assertEqual(exchange.status, Exchange.PENDING)
        self.assertEqual(self.client.get(reverse("api_person", args=[self.pa.id])).status_code, 400)
        self.client.logout()
        self.client.login(username="student_b", password="skillswap123")
        response = self.client.post(reverse("api_exchange_action", args=[exchange.id, "reject"]), data="{}", content_type="application/json")
        self.assertEqual(response.status_code, 200)
        exchange.refresh_from_db()
        self.assertEqual(exchange.status, Exchange.REJECTED)

    def test_profile_edit_and_search_filter(self):
        self.client.login(username="student_a", password="skillswap123")
        response = self.client.put(reverse("api_profile"), data='{"name":"Ayesha K","university":"Air University","bio":"Design student","offered":[%d],"wanted":[%d]}' % (self.design.id, self.python.id), content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.pa.refresh_from_db()
        self.assertEqual(self.pa.display_name, "Ayesha K")
        response = self.client.get(reverse("api_people") + "?q=Python&category=Technology")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["people"][0]["name"], "Hamza")

    def test_exact_mutual_match_and_request_message(self):
        self.client.login(username="student_a", password="skillswap123")
        response = self.client.get(reverse("api_people"))
        match = response.json()["people"][0]
        self.assertTrue(match["mutual"])
        self.assertEqual(match["score"], 100)
        detail = self.client.get(reverse("api_person", args=[self.pb.id])).json()
        self.assertIn("requestDraft", detail)
        self.assertEqual(len(detail["learningPlan"]), 3)
        self.assertTrue(detail["firstSession"])
        created = self.client.post(reverse("api_exchanges"), data='{"personId": %d, "message":"Let us trade skills!"}' % self.pb.id, content_type="application/json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.json()["exchange"]["message"], "Let us trade skills!")

    def test_one_way_match_scores_lower_with_same_category_bonus(self):
        SkillOffer.objects.filter(profile=self.pa).delete()
        SkillWant.objects.filter(profile=self.pb).delete()
        SkillOffer.objects.create(profile=self.pa, skill=self.python)
        score, mutual = scoring(self.pa, self.pb)
        self.assertEqual(score, 60)
        self.assertFalse(mutual)

    def test_ai_explanation_and_first_session_fallbacks(self):
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            explanation, plan, _ = match_copy(self.pa, self.pb, 100)
        self.assertIn("Python Programming", plan)
        self.assertIn("Hamza", explanation)
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-key"}), patch("exchange.matching.urllib.request.urlopen", side_effect=TimeoutError):
            explanation, plan, _ = match_copy(self.pa, self.pb, 100)
        self.assertIn("Python Programming", plan)
        self.assertIn("Hamza", explanation)

    def test_skill_catalog_is_searchable_and_free_text_suggests_tags(self):
        self.client.login(username="student_a", password="skillswap123")
        response = self.client.post(reverse("api_skill_suggest"), data='{"text":"I can make logos and posters"}', content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(any(x["name"] == "Graphic Design" for x in response.json()["skills"]))
        self.assertTrue(response.json()["skills"])

    def test_profile_accepts_more_skill_tags(self):
        self.client.login(username="student_a", password="skillswap123")
        extra = [Skill.objects.create(name=f"Skill {i}", category="Other").id for i in range(1, 13)]
        response = self.client.put(reverse("api_profile"), data=json.dumps({"name":"Ayesha", "offered":extra, "wanted":[]}), content_type="application/json")
        self.assertEqual(response.status_code, 200)

    def test_frontend_and_unauthenticated_api(self):
        self.assertContains(self.client.get("/"), "/static/app/app.js")
        response = self.client.get(reverse("api_skills"))
        self.assertEqual(response.status_code, 401)

    def test_signup_creates_a_real_profile_and_session(self):
        response = self.client.post(reverse("api_signup"), data='{"username":"newlearner","name":"New Learner","email":"learner@example.edu","password":"a-very-strong-skill-swap-passphrase"}', content_type="application/json")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(User.objects.filter(username="newlearner", profile__display_name="New Learner").exists())
        self.assertTrue(self.client.get(reverse("api_session")).json()["authenticated"])
