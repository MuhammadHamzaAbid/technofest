from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from exchange.models import Profile, Skill, SkillOffer, SkillWant, Exchange

PEOPLE = [
    ("student_a", "Ayesha Khan", "Graphic Design", ["Canva", "Illustrator"], ["Python Programming"], "I turn ideas into visual stories."),
    ("student_b", "Hamza Ahmed", "Python Programming", ["Python Programming", "Data Analysis"], ["Graphic Design"], "Building small tools and learning by making."),
    ("sana", "Sana Malik", "Video Editing", ["Video Editing", "Photography"], ["Digital Marketing"], "Short-form video maker and camera nerd."),
    ("bilal", "Bilal Raza", "Digital Marketing", ["Digital Marketing", "Copywriting"], ["Video Editing"], "Helping student ideas find their audience."),
    ("noor", "Noor Fatima", "UI Design", ["UI Design", "Figma"], ["Frontend Development"], "Thoughtful interfaces, one pixel at a time."),
    ("zain", "Zain Ali", "Frontend Development", ["Frontend Development", "HTML & CSS"], ["UI Design"], "Making useful things for the web."),
    ("hiba", "Hiba Shah", "Public Speaking", ["Public Speaking", "Writing"], ["Excel & Data"], "Finding confidence in every room."),
    ("usman", "Usman Tariq", "Excel & Data", ["Excel & Data", "Python Programming"], ["Public Speaking"], "Turning messy data into clear answers."),
    ("maham", "Maham Noor", "Illustration", ["Illustration", "Graphic Design"], ["Writing"], "Illustrator who loves collaborative projects."),
    ("daniyal", "Daniyal Sheikh", "3D Modeling", ["3D Modeling", "Video Editing"], ["Excel & Data"], "Learning to bring ideas into three dimensions."),
]

class Command(BaseCommand):
    help = "Create or refresh ten local demo students and sample exchanges."

    def handle(self, *args, **kwargs):
        # Hash once; every seeded account shares this documented demo password.
        demo_user = User(username="demo-template")
        demo_user.set_password("skillswap123")
        demo_password = demo_user.password
        skill_categories = {
            "Graphic Design": "Design", "Canva": "Design", "Illustrator": "Design", "UI Design": "Design", "Figma": "Design", "Illustration": "Design",
            "Python Programming": "Technology", "Data Analysis": "Technology", "Frontend Development": "Technology", "HTML & CSS": "Technology", "3D Modeling": "Technology",
            "Video Editing": "Media", "Photography": "Media", "Digital Marketing": "Business", "Copywriting": "Business", "Excel & Data": "Business",
            "Public Speaking": "Communication", "Writing": "Communication",
        }
        skills = {name: Skill.objects.get_or_create(name=name, defaults={"category": cat})[0] for name, cat in skill_categories.items()}
        profiles = {}
        for username, name, primary, offers, wants, bio in PEOPLE:
            user, _ = User.objects.get_or_create(username=username, defaults={"email": f"{username}@skillswap.demo"})
            user.password = demo_password
            user.save()
            p, _ = Profile.objects.get_or_create(user=user, defaults={"display_name": name, "bio": bio})
            p.display_name, p.bio = name, bio
            p.save()
            SkillOffer.objects.filter(profile=p).delete()
            SkillWant.objects.filter(profile=p).delete()
            for skill in offers: SkillOffer.objects.create(profile=p, skill=skills[skill], note="Happy to teach through a hands-on mini project")
            for skill in wants: SkillWant.objects.create(profile=p, skill=skills[skill])
            profiles[username] = p
        a, b = profiles["student_a"], profiles["student_b"]
        Exchange.objects.filter(sender=a, receiver=b, status=Exchange.PENDING).delete()
        Exchange.objects.get_or_create(sender=profiles["hiba"], receiver=profiles["usman"], sender_teaches=skills["Public Speaking"], receiver_teaches=skills["Excel & Data"], defaults={"status": Exchange.PENDING})
        Exchange.objects.get_or_create(sender=profiles["sana"], receiver=profiles["bilal"], sender_teaches=skills["Video Editing"], receiver_teaches=skills["Digital Marketing"], defaults={"status": Exchange.ACCEPTED})
        Exchange.objects.get_or_create(sender=profiles["noor"], receiver=profiles["zain"], sender_teaches=skills["UI Design"], receiver_teaches=skills["Frontend Development"], defaults={"status": Exchange.COMPLETED})
        self.stdout.write(self.style.SUCCESS("Seeded 10 students. Password for all demo accounts: skillswap123"))
