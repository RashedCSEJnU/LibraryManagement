FROM python:3.13-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 5000

# Seed the database then start the Flask dev server bound to all interfaces.
CMD ["sh", "-c", "python seed.py && python run.py"]
