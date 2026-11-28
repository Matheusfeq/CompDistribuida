FROM python:3.12-alpine
WORKDIR /app
RUN pip install --no-cache-dir paho-mqtt==2.1.0
COPY simulador.py .
# -u: log sem buffer, aparece na hora no "docker compose logs"
CMD ["python", "-u", "simulador.py"]
