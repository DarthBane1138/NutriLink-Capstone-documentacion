from django.urls import path
from . import views

app_name = 'patients'

urlpatterns = [
    path('gestion/', views.gestion, name='gestion'),
    path('<int:id_paciente>/historial-clinico/', views.historialClinico, name='historial-clinico'),
    path('<int:id_paciente>/metricas/', views.metricas, name='metricas'),
    path('<int:id_paciente>/diabetes/', views.diabetes, name='diabetes'),
    path('<int:id_paciente>/deportiva/', views.deportiva, name='deportiva'),
    path('<int:id_paciente>/pediatria/', views.pediatria, name='pediatria'),
    path('<int:id_paciente>/renal/', views.renal, name='renal'),
    path('<int:id_paciente>/examenes/', views.examenes, name='examenes'),
    path('<int:id_paciente>/encuesta/', views.encuesta, name='encuesta'),
    path('<int:id_paciente>/encuesta-global-subjetiva/', views.encuesta_egs, name='encuesta-egs'),
    path('<int:id_paciente>/registro-dietario/', views.registroDietario, name='registro-dietario'),
    path('<int:id_paciente>/grafico_adecuacion_dieta/', views.grafico_adecuacion_dieta_ajax, name='grafico_adecuacion_dieta_ajax'),
    path('<int:id_paciente>/minuta/', views.minuta, name='minuta'),
    path('chat/', views.chat, name='chat'),
    path('info-general/<int:id_paciente>/enviar_credenciales/', views.enviar_credenciales, name='enviar_credenciales'),
    path('<int:id_paciente>/credenciales/', views.credenciales_paciente, name='credenciales'),
    path('<int:id_paciente>/enviar_minuta_por_correo/', views.enviar_minuta_por_correo, name='enviar_minuta_por_correo'),
]