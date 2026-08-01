## Extra Setup Required

### MongoDB
1. Download MongoDB Community: https://www.mongodb.com/try/download/community
2. Install and start MongoDB service
3. No configuration needed — database created automatically

### Run the App
1. ollama pull gemma3
2. ollama run gemma3        ← Terminal 1, keep open
3. pip install -r requirements.txt
4. python app.py            ← Terminal 2
5. Open: http://127.0.0.1:8000
6. API Docs: http://127.0.0.1:8000/docs   ← FastAPI auto docs
