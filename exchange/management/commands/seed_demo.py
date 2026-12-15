from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from exchange.models import Profile, Skill, SkillOffer, SkillWant, Exchange

PEOPLE = [
    ("student_a", "Ayesha Khan", "Graphic Design", ["Graphic Design", "Canva", "Illustrator"], ["Python Programming"], "I turn ideas into visual stories."),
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

    def add_arguments(self, parser):
        parser.add_argument("--skills-only", action="store_true", help="Add the full skill catalog without refreshing demo profiles.")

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
        skill_categories.update({
            "Adobe Photoshop":"Design","Adobe InDesign":"Design","Brand Identity":"Design","Logo Design":"Design","Poster Design":"Design","Typography":"Design","Digital Illustration":"Design","Procreate":"Design","Motion Design":"Design","Design Systems":"Design","UX Research":"Design","Wireframing":"Design","Prototyping":"Design","Accessibility Design":"Design",
            "Web Design":"Technology","Product Design":"Design","Presentation Design":"Design","3D Design":"Design","Interior Design":"Design","Fashion Design":"Design","Architecture":"Design",
            "JavaScript":"Technology","TypeScript":"Technology","React":"Technology","Vue.js":"Technology","Next.js":"Technology","Node.js":"Technology","Django":"Technology","Flask":"Technology","Java":"Technology","C++":"Technology","C#":"Technology","PHP":"Technology","SQL":"Technology","Database Design":"Technology","Git & GitHub":"Technology","API Development":"Technology","Mobile App Development":"Technology","Android Development":"Technology","iOS Development":"Technology","Cybersecurity":"Technology","Networking":"Technology","Linux":"Technology","Cloud Computing":"Technology","DevOps":"Technology","Testing & QA":"Technology","Arduino":"Technology","Robotics":"Technology","Game Development":"Technology","Unity":"Technology","Unreal Engine":"Technology","Machine Learning":"Technology","Artificial Intelligence":"Technology","Deep Learning":"Technology","Data Science":"Technology","Statistics":"Technology","Pandas":"Technology","Data Visualization":"Technology","Power BI":"Technology","Tableau":"Technology","Google Sheets":"Business","Microsoft Excel":"Business","Accounting":"Business","Bookkeeping":"Business","Financial Literacy":"Business","Business Planning":"Business","Entrepreneurship":"Business","Market Research":"Business","Project Management":"Business","Product Management":"Business","Sales":"Business","Negotiation":"Business","Leadership":"Business","Operations":"Business","Human Resources":"Business","SEO":"Business","Social Media Marketing":"Business","Content Marketing":"Business","Email Marketing":"Business","Advertising":"Business","Community Management":"Business",
            "Adobe Premiere Pro":"Media","DaVinci Resolve":"Media","After Effects":"Media","Filmmaking":"Media","Scriptwriting":"Media","Podcasting":"Media","Audio Editing":"Media","Sound Design":"Media","Music Production":"Media","DJing":"Media","Voice Acting":"Media","Lighting":"Media","Cinematography":"Media","Portrait Photography":"Media","Product Photography":"Media","Photo Editing":"Media","Animation":"Media","Livestreaming":"Media",
            "Academic Writing":"Communication","Creative Writing":"Communication","Technical Writing":"Communication","Copywriting":"Communication","Proofreading":"Communication","Research":"Communication","Tutoring":"Communication","Teaching":"Communication","Storytelling":"Communication","Debate":"Communication","Interview Skills":"Communication","Languages":"Communication","English Conversation":"Communication","Urdu":"Communication","Arabic":"Communication","Public Relations":"Communication",
            "Cooking":"Lifestyle","Baking":"Lifestyle","Fitness":"Lifestyle","Yoga":"Lifestyle","Meditation":"Lifestyle","First Aid":"Lifestyle","Gardening":"Lifestyle","Event Planning":"Lifestyle","Time Management":"Lifestyle","Study Skills":"Lifestyle","Note-taking":"Lifestyle","Chess":"Lifestyle","Calligraphy":"Lifestyle","Sewing":"Lifestyle","DIY & Crafts":"Lifestyle",
        })
        skills = {name: Skill.objects.get_or_create(name=name, defaults={"category": cat})[0] for name, cat in skill_categories.items()}
        if kwargs.get("skills_only"):
            self.stdout.write(self.style.SUCCESS(f"Added or confirmed {len(skills)} catalog skills."))
            return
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
