"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, re_path
from exchange import api

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/session/', api.session, name='api_session'),
    path('api/csrf/', api.csrf, name='api_csrf'),
    path('api/login/', api.login_view, name='api_login'),
    path('api/logout/', api.logout_view, name='api_logout'),
    path('api/signup/', api.signup_view, name='api_signup'),
    path('api/profile/', api.profile_view, name='api_profile'),
    path('api/skills/', api.skills_view, name='api_skills'),
    path('api/skills/suggest/', api.skill_suggest_view, name='api_skill_suggest'),
    path('api/profile/bio-suggest/', api.bio_suggest_view, name='api_bio_suggest'),
    path('api/people/', api.people_view, name='api_people'),
    path('api/people/<int:profile_id>/', api.person_view, name='api_person'),
    path('api/exchanges/', api.dispatch_exchanges, name='api_exchanges'),
    path('api/exchanges/<int:exchange_id>/<str:action>/', api.exchange_action_view, name='api_exchange_action'),
    re_path(r'^(?!api/|admin/|static/).*$', api.frontend, name='frontend'),
]
