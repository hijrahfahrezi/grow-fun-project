# grow_backend/settings.py

import os
from pathlib import Path
from dotenv import load_dotenv

# ... (Biarkan bagian atas seperti apa adanya) ...
BASE_DIR = Path(__file__).resolve().parent.parent

# PENTING: Ganti ini di produksi!
SECRET_KEY = 'django-insecure-YOUR-SECRET-KEY-HERE'

load_dotenv(os.path.join(BASE_DIR, '.env'))

# ... (Biarkan DEBUG = True) ...
DEBUG = True

ALLOWED_HOSTS = []

# --- TAMBAHKAN APLIKASI KITA ---
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Aplikasi pihak ketiga
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',

    # Aplikasi kita
    'game.apps.GameConfig',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    
    # Tambahkan CorsMiddleware di paling atas (atau di atas CommonMiddleware)
    'corsheaders.middleware.CorsMiddleware',

    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

# ... (ROOT_URLCONF, TEMPLATES, WSGI_APPLICATION biarkan) ...

# --- KONFIGURASI DATABASE (Biarkan SQLite untuk dev) ---
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

# ... (AUTH_PASSWORD_VALIDATORS biarkan) ...

# --- (LANGUAGE_CODE, TIME_ZONE, USE_I18N, USE_L10N, USE_TZ biarkan) ...

# ... (STATIC_URL biarkan) ...

# --- KONFIGURASI REST FRAMEWORK & JWT ---
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
}

from datetime import timedelta

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
}

# --- KONFIGURASI CORS (SANGAT PENTING) ---
# Untuk development, kita izinkan server React (port 3000)
CORS_ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
]
# Atau, untuk testing yang lebih longgar (TIDAK disarankan untuk produksi)
# CORS_ALLOW_ALL_ORIGINS = True


DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

STATIC_URL = 'static/'

ROOT_URLCONF = 'grow_backend.urls'
