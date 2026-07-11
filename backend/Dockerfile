FROM python:3.13-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# NOTE: psycopg[binary] ships prebuilt wheels for the common platforms, so no
# OS-level compiler/build toolchain is installed here — keeping the image
# minimal and avoiding an unnecessary build-tools layer in the final image.

ARG BUILD_ENV=prod

COPY requirements/ /app/requirements/
RUN pip install --no-cache-dir -r requirements/${BUILD_ENV}.txt

COPY . /app

RUN useradd -m appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000"]
