import app

payload = {
    'name': 'Test User',
    'email': 'test@example.com',
    'phone': '9999999999',
    'event': 'Tech Innovation Summit 2026',
    'ticket_type': 'General',
    'date': '2026-07-15',
    'time': '9:00 AM'
}
model = app.RegisterModel(**payload)
result = app.register(model)
print('result type:', type(result))
print('result repr:', repr(result))
if hasattr(result, 'dict'):
    print('dict:', result.dict())
else:
    print('result direct:', result)
