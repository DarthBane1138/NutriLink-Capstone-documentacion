from django.urls import path
from . import views

app_name = 'panel_admin'

urlpatterns = [
    path('login/', views.login_admin, name='login'),
    path('revision/', views.revision, name='revision'),
]