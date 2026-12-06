import os, re
from datetime import date
from decimal import Decimal
from pathlib import Path
from contextlib import contextmanager
from concurrent.futures import ThreadPoolExecutor

import pymysql, httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException, Header, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).parent
load_dotenv(ROOT / '.env')
ML_URL = 'https://credit-default-lqbd.onrender.com/predict'
app = FastAPI(title='CredResolve AI')
# Password-free demo is deliberately restricted to the local computer.
@app.middleware('http')
async def local_demo_only(request: Request, call_next):
    if (not request.client or request.client.host not in ('127.0.0.1', '::1')
            or request.url.hostname not in ('127.0.0.1', 'localhost', '::1')
            or os.getenv('VERCEL')):
        return JSONResponse({'detail': 'Local academic demo only. Public access requires protection.'}, status_code=403)
    return await call_next(request)

# 1. MySQL connection
@contextmanager
def db():
    conn = pymysql.connect(host=os.getenv('DB_HOST', 'localhost'),
        port=int(os.getenv('DB_PORT', '3306')), user=os.getenv('DB_USER', 'root'),
        password=os.getenv('DB_PASSWORD', ''), database='credresolve_demo',
        cursorclass=pymysql.cursors.DictCursor)
    try:
        with conn.cursor() as c:
            yield c
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

# 2. Demo workspace selection (NOT authentication)
@app.get('/api/profiles')
def profiles():
    with db() as c:
        c.execute('SELECT id, name FROM customers ORDER BY id')
        customers = c.fetchall()
        c.execute("SELECT id,display_name,role FROM users WHERE role IN ('manager','officer') ORDER BY id")
        staff = c.fetchall()
    return {'customers': customers, 'staff': staff}


def current_user(x_demo_role: str = Header(''), x_demo_id: int = Header(0)):
    if x_demo_role not in ('manager', 'officer', 'customer') or x_demo_id <= 0:
        raise HTTPException(400, 'Select a demo workspace and profile.')
    with db() as c:
        if x_demo_role == 'customer':
            c.execute('SELECT id, name AS display_name FROM customers WHERE id=%s', (x_demo_id,))
        else:
            c.execute('SELECT id,display_name FROM users WHERE id=%s AND role=%s', (x_demo_id, x_demo_role))
        profile = c.fetchone()
    if not profile:
        raise HTTPException(404, 'Demo profile not found.')
    return {**profile, 'role': x_demo_role}


def allow(user, *roles):
    # Restricts actions within the selected demo role, not a verified identity.
    if user['role'] not in roles:
        raise HTTPException(403, 'This action is not available in the selected workspace.')

@app.get('/api/me')
def me(user=Depends(current_user)):
    return user

# 3. Account creation
class NewProfile(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=3, max_length=150)

class CustomerProfile(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    exposure: float = Field(ge=0, le=9999999999)
    credit_limit: float = Field(gt=0, le=9999999999)
    age: int = Field(ge=18, le=120)
    education: int = Field(ge=1, le=4)
    marriage: int = Field(ge=1, le=3)
    max_delay: int = Field(ge=-2, le=9)
    payment_ratio: float = Field(ge=0, le=100)
    income: float = Field(ge=0, le=9999999999)
    expenses: float = Field(ge=0, le=9999999999)
    repayment: float = Field(ge=0, le=9999999999)


class NewCustomer(NewProfile, CustomerProfile):
    pass


def insert_profile(c, body, role):
    email = body.email.strip().lower()
    if not body.name.strip() or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
        raise HTTPException(400, 'Enter a valid name and email.')
    try:
        c.execute('INSERT INTO users(email,role,display_name) VALUES(%s,%s,%s)',
                  (email, role, body.name.strip()))
    except pymysql.err.IntegrityError as e:
        if e.args[0] == 1062:
            raise HTTPException(409, 'This email is already registered.')
        raise
    return c.lastrowid

@app.post('/api/officers')
def create_officer(body: NewProfile, user=Depends(current_user)):
    allow(user, 'manager')
    with db() as c:
        insert_profile(c, body, 'officer')
    return {'message': 'Officer account created.'}

@app.get('/api/officers')
def officers(user=Depends(current_user)):
    allow(user, 'manager')
    with db() as c:
        c.execute("SELECT id,email,display_name FROM users WHERE role='officer' ORDER BY id")
        return c.fetchall()


def register_customer(body):
    # Transaction: directory entry and customer profile are saved together.
    with db() as c:
        uid = insert_profile(c, body, 'customer')
        c.execute('''INSERT INTO customers(user_id,name,exposure,credit_limit,age,education,marriage,
            max_delay,utilization,payment_ratio,income,expenses,repayment)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)''',
            (uid, body.name.strip(), body.exposure, body.credit_limit, body.age, body.education,
             body.marriage, body.max_delay, body.exposure/body.credit_limit, body.payment_ratio,
             body.income, body.expenses, body.repayment))
        cid = c.lastrowid
        c.execute('SELECT * FROM customers WHERE id=%s', (cid,))
        row = c.fetchone()
    # Account stays saved even if Render is temporarily unavailable.
    try:
        result = save_prediction(row)
        return {'id': cid, 'message': 'Customer saved and risk assessed.', 'prediction': result}
    except HTTPException as e:
        return {'id': cid, 'message': 'Customer saved. Prediction unavailable; retry from the customer dashboard.', 'prediction': None}

@app.post('/api/signup')
def signup(body: NewCustomer):
    return register_customer(body)  # demo registration is customer-only

@app.post('/api/customers')
def create_customer(body: NewCustomer, user=Depends(current_user)):
    allow(user, 'manager', 'officer')
    return register_customer(body)

# 4. Account directory and access control
@app.get('/api/customers')
def customers(user=Depends(current_user)):
    sql = '''SELECT c.*,u.email,p.probability,p.threshold_value,p.source,p.created_at
        FROM customers c LEFT JOIN users u ON c.user_id=u.id
        LEFT JOIN predictions p ON p.id=(SELECT MAX(id) FROM predictions WHERE customer_id=c.id)'''
    with db() as c:
        if user['role'] == 'customer':
            c.execute(sql+' WHERE c.id=%s ORDER BY c.id', (user['id'],))
        else:
            c.execute(sql+' ORDER BY c.id')
        rows = c.fetchall()
    for row in rows:
        row['risk'] = risk_level(row['probability'], row['threshold_value'])
    return rows


def get_customer(cid, user):
    with db() as c:
        c.execute('SELECT * FROM customers WHERE id=%s', (cid,))
        row = c.fetchone()
    if not row or (user['role'] == 'customer' and row['id'] != user['id']):
        raise HTTPException(404, 'Customer not found.')
    return row

@app.get('/api/customers/{cid}')
def details(cid: int, user=Depends(current_user)):
    row = get_customer(cid, user)
    with db() as c:
        c.execute('SELECT * FROM predictions WHERE customer_id=%s ORDER BY id DESC LIMIT 10', (cid,))
        predictions = c.fetchall()
        c.execute('SELECT * FROM payments WHERE customer_id=%s ORDER BY month_date DESC LIMIT 6', (cid,))
        payments = c.fetchall()[::-1]
    for p in predictions:
        p['risk'] = risk_level(p['probability'], p['threshold_value'])
    return {'customer': row, 'predictions': predictions, 'payments': payments}

# Payment history: staff enter one monthly record; customers only view their own.
class PaymentRecord(BaseModel):
    month_date: date
    bill: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    paid: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    delay_months: int = Field(ge=0, le=120)

@app.post('/api/customers/{cid}/payments')
def add_payment(cid: int, body: PaymentRecord, user=Depends(current_user)):
    allow(user, 'manager', 'officer')
    get_customer(cid, user)
    month = body.month_date.replace(day=1)
    if month > date.today().replace(day=1):
        raise HTTPException(400, 'Choose the current month or an earlier month.')
    try:
        with db() as c:
            c.execute('INSERT INTO payments(customer_id,month_date,bill,paid,delay_months) VALUES(%s,%s,%s,%s,%s)',
                      (cid, month, body.bill, body.paid, body.delay_months))
    except pymysql.err.IntegrityError as e:
        if e.args[0] == 1062:
            raise HTTPException(409, 'A payment record already exists for this month.')
        raise
    return {'message': 'Payment record saved. Financial history updated.'}


# 5. Render prediction and three-level display policy
# The API threshold is unchanged. Medium is an application-level early warning band.
def risk_level(p, threshold):
    if p is None or threshold is None:
        return 'Not assessed'
    if p >= threshold:
        return 'High'
    if p >= threshold/2:
        return 'Medium'
    return 'Low'


def features(row):
    return {'MAX_DELAY': row['max_delay'], 'UTILIZATION': float(row['utilization']),
            'PAYMENT_RATIO': float(row['payment_ratio']), 'LIMIT_BAL': float(row['credit_limit']),
            'AGE': row['age'], 'EDUCATION': row['education'], 'MARRIAGE': row['marriage']}


def render_predict(payload):
    try:
        response = httpx.post(ML_URL, json=payload, timeout=90)
        response.raise_for_status()
        result = response.json()
        p, t = float(result['default_probability']), float(result['threshold'])
        if not (0 <= p <= 1 and 0 < t < 1):
            raise ValueError('Invalid probability')
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        raise HTTPException(502, 'Render prediction unavailable. Please try again; no invented result is saved.')
    return {'probability': p, 'threshold': t, 'risk': risk_level(p, t), 'decision': str(result.get('decision', '')), 'source': 'Render'}


def save_prediction(row):
    result = render_predict(features(row))
    with db() as c:
        c.execute('INSERT INTO predictions(customer_id,probability,threshold_value,source) VALUES(%s,%s,%s,%s)',
                  (row['id'], result['probability'], result['threshold'], 'Render'))
    return result

@app.post('/api/predict/{cid}')
def predict(cid: int, user=Depends(current_user)):
    return save_prediction(get_customer(cid, user))

# 6. Edit a customer and save before/after predictions in one transaction.
@app.post('/api/customers/{cid}/edit')
def edit_customer(cid: int, body: CustomerProfile, user=Depends(current_user)):
    allow(user, 'manager', 'officer')
    old = get_customer(cid, user)
    if not body.name.strip():
        raise HTTPException(400, 'Enter a customer name.')
    updated = {**old, **body.model_dump(), 'name': body.name.strip(),
               'utilization': body.exposure/body.credit_limit}
    # Both scores come from the same live model, not seeded demo scores.
    before = render_predict(features(old))
    after = render_predict(features(updated))
    with db() as c:
        c.execute('SELECT * FROM customers WHERE id=%s FOR UPDATE', (cid,))
        if c.fetchone() != old:
            raise HTTPException(409, 'Customer details changed. Reopen the account and try again.')
        c.execute('''UPDATE customers SET name=%s, exposure=%s, credit_limit=%s,
            age=%s, education=%s, marriage=%s, max_delay=%s, utilization=%s,
            payment_ratio=%s, income=%s, expenses=%s, repayment=%s WHERE id=%s''',
            tuple(updated[k] for k in ('name','exposure','credit_limit','age','education',
                'marriage','max_delay','utilization','payment_ratio','income','expenses','repayment')) + (cid,))
        if old['user_id'] is not None:
            c.execute('UPDATE users SET display_name=%s WHERE id=%s', (updated['name'], old['user_id']))
        for result in (before, after):
            c.execute('INSERT INTO predictions(customer_id,probability,threshold_value,source) VALUES(%s,%s,%s,%s)',
                (cid, result['probability'], result['threshold'], 'Render'))
    return {'message': 'Customer updated and both risk predictions saved.', 'before': before, 'after': after}

# 7. Explainable AI: local sensitivity, using actual model calls, not invented weights.
@app.post('/api/explain/{cid}')
def explain(cid: int, user=Depends(current_user)):
    row = get_customer(cid, user)
    original = features(row)
    baseline = render_predict(original)
    scenarios = [('MAX_DELAY', 'One month less delay', max(-2, original['MAX_DELAY']-1)),
                 ('UTILIZATION', '20% lower utilization', original['UTILIZATION']*.8),
                 ('PAYMENT_RATIO', 'Higher payment ratio (+0.10)', min(100, original['PAYMENT_RATIO']+.10))]
    def compare(scenario):
        key, label, value = scenario
        if value == original[key]:
            return {'label': label, 'feature': key, 'original': original[key], 'changed': value, 'status': 'Already at scenario limit'}
        try:
            result = render_predict({**original, key: value})
            return {'label': label, 'feature': key, 'original': original[key], 'changed': value,
                    'probability': result['probability'], 'delta': result['probability']-baseline['probability']}
        except HTTPException:
            return {'label': label, 'feature': key, 'status': 'Scenario unavailable'}
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(compare, scenarios))
    return {'baseline': baseline, 'scenarios': results}

@app.get('/')
def home():
    return FileResponse(ROOT/'static'/'index.html')

app.mount('/static', StaticFiles(directory=ROOT/'static'), name='static')
