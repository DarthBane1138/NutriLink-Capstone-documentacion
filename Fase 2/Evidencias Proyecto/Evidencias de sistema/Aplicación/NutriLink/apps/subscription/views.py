from django.shortcuts import render, redirect
from django.conf import settings

# Create your views here.
def subscription(request):
    print("BASE_DIR:", settings.BASE_DIR)
    return render(request, 'subscription/subscription.html')