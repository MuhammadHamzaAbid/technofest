from django.conf import settings
from django.db import models


class Profile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    display_name = models.CharField(max_length=80)
    university = models.CharField(max_length=120, default="Air University · Karachi")
    bio = models.CharField(max_length=240, blank=True)
    avatar_color = models.CharField(max_length=7, default="#e8785e")

    def __str__(self):
        return self.display_name


class Skill(models.Model):
    name = models.CharField(max_length=80, unique=True)
    category = models.CharField(max_length=40, default="Other")

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class SkillOffer(models.Model):
    profile = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name="offers")
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name="offers")
    note = models.CharField(max_length=160, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["profile", "skill"], name="unique_profile_offer")]


class SkillWant(models.Model):
    profile = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name="wants")
    skill = models.ForeignKey(Skill, on_delete=models.CASCADE, related_name="wants")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["profile", "skill"], name="unique_profile_want")]


class Exchange(models.Model):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    COMPLETED = "completed"
    STATUS_CHOICES = [(s, s.title()) for s in [PENDING, ACCEPTED, REJECTED, COMPLETED]]
    sender = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name="sent_exchanges")
    receiver = models.ForeignKey(Profile, on_delete=models.CASCADE, related_name="received_exchanges")
    sender_teaches = models.ForeignKey(Skill, on_delete=models.PROTECT, related_name="sender_exchange")
    receiver_teaches = models.ForeignKey(Skill, on_delete=models.PROTECT, related_name="receiver_exchange")
    message = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default=PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
