import asyncio
from fastapi.testclient import TestClient
import app

print('MONGO_AVAILABLE=', app.MONGO_AVAILABLE)
print('Mongo client type:', type(app.client), 'col:', type(app.col))

client = TestClient(app.app)
payload = {
    'name': 'Test User',
    'email': 'test@example.com',
    'phone': '9999999999',
    'event': 'Tech Innovation Summit 2026',
    'ticket_type': 'General',
    'date': '2026-07-15',
    'time': '9:00 AM'
}
response = client.post('/api/register', json=payload)
print('status', response.status_code)
print('response json', response.text)
