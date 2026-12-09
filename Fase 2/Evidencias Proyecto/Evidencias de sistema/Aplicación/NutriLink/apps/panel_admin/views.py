from django.shortcuts import render

# Create your views here.
def login_admin(request):
    return render(request, 'panel_admin/login.html')

def revision(request):
    return render(request, 'panel_admin/revision.html')