// 1. Shared state and API connection
const $ = id => document.getElementById(id);
let selectedId = 0, profiles = {customers:[],staff:[]};
let user = null, role = 'customer', records = [], page = 'Overview', version = 0;
const roleNames = {manager:'Bank Manager', officer:'Bank Officer', customer:'Customer'};
const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => 'NT$ '+Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2});
const pct = n => n == null ? '—' : (Number(n)*100).toFixed(2)+'%';
const code = id => 'CR'+String(id).padStart(4,'0');
const badge = risk => `<span class="badge ${safe(String(risk).toLowerCase())}">${safe(risk)}</span>`;

async function api(path, data, method) {
    const response = await fetch('/api/'+path, {
        method: method || (data === undefined ? 'GET' : 'POST'),
        headers: {'Content-Type':'application/json', ...(selectedId ? {'X-Demo-Role':role,'X-Demo-Id':String(selectedId)} : {})},
        ...(data === undefined ? {} : {body:JSON.stringify(data)})
    });
    const result = await response.json().catch(()=>({detail:"Unable to complete the request. Check the server and try again."}));
    if (!response.ok) {
        throw Error(typeof result.detail==='string' ? result.detail : Array.isArray(result.detail) ? result.detail.map(x=>x.msg).join('; ') : 'Request failed.');
    }
    return result;
}
function screen(name) {
    version++;
    ['landing','selection','dashboard'].forEach(id => $(id).hidden=id!==name);
    document.body.classList.toggle('in-dashboard',name==='dashboard');
    window.scrollTo(0,0);
}
function showLanding(){screen('landing');}
async function showWorkspace(preselect=0){
    user=null;selectedId=0;records=[];role='customer';screen('selection');$('selectionError').textContent='';
    $('profileSelect').innerHTML='<option value="">Loading profiles…</option>';
    try{profiles=await api('profiles');chooseRole(role);if(preselect)$('profileSelect').value=String(preselect);}
    catch(error){$('selectionError').textContent=error.message;}
}
function chooseRole(value){
    role=value;
    [...$('roles').children].forEach((b,i)=>b.classList.toggle('active',['manager','officer','customer'][i]===value));
    const list=value==='customer'?profiles.customers:profiles.staff.filter(x=>x.role===value);
    $('profileLabel').textContent=value==='customer'?'Select customer ID and name':'Select '+roleNames[value]+' profile';
    $('profileSelect').innerHTML='<option value="">Choose a profile</option>'+list.map(x=>`<option value="${Number(x.id)}">${value==='customer'?code(x.id)+' — ':''}${safe(x.name||x.display_name||roleNames[value])}</option>`).join('');
    if(list.length===1)$('profileSelect').value=String(list[0].id);
}
function logout(){showWorkspace();}
function status(text, error=false){$('message').textContent=text;$('message').className=error?'error':'success';}
function busy(button, text){const original=button.textContent;button.disabled=true;button.textContent=text;return ()=>{button.disabled=false;button.textContent=original;};}

// 2. Demo workspace selection and navigation
$('workspaceForm').onsubmit=async event=>{
    event.preventDefault();
    const done=busy(event.currentTarget.querySelector('button'),'Opening…');
    selectedId=Number($('profileSelect').value);
    try{await enterDashboard();}catch(error){$('selectionError').textContent=error.message;selectedId=0;}
    finally{done();}
};
async function enterDashboard(){
    user=await api('me');
    $('roleName').textContent=roleNames[user.role].toUpperCase();
    $('crumb').textContent=roleNames[user.role].toUpperCase();
    $('identity').textContent=(user.role==='customer'?code(user.id)+' · ':'')+(user.display_name||roleNames[user.role]);
    screen('dashboard');await navigate('Overview');
}
const menus = {
    manager: ['Overview','Accounts','Officer accounts','Model analytics','Assistance requests'],
    officer: ['Overview','Accounts','Add customer','Assistance requests'],
    customer: ['Overview','Repayment planner','Assistance requests']
};
function sidebar(){
    $('sideNav').innerHTML=menus[user.role].map(name=>`<button class="navitem ${page===name?'active':''}" onclick="navigate('${name}')"><span>◈</span>${name}</button>`).join('');
}
async function navigate(name){
    if(!user)return;
    const request=++version; page=name; sidebar(); $('pageTitle').textContent=name;
    status(''); $('view').innerHTML='<p class="empty">Loading…</p>'; window.scrollTo(0,0);
    try{
        if(name==='Add customer'){renderCustomerForm();return;}
        if(name==='Officer accounts'){const data=await api('officers');if(request===version)renderOfficers(data);return;}
        if(name==='Model analytics'){const data=await api('model');if(request===version)renderModel(data);return;}
        if(name==='Assistance requests'){const data=await api('assistance');if(request===version)renderAssistance(data);return;}
        const data=await api('customers');if(request!==version)return;records=data;
        if(user.role==='customer'){
            if(!records.length){$('view').textContent='Customer unavailable.';return;}
            if(name==='Repayment planner'){renderPlanner();return;}
            await openCustomer(records[0].id);return;
        }
        if(name==='Accounts'){renderAccounts();return;}
        renderOverview();
    }catch(error){if(request===version){$('view').innerHTML='';status(error.message,true);}}
}
function stat(label,value,extra=''){return `<article><small>${safe(label)}</small><h2>${safe(value)}</h2>${extra}</article>`;}
function renderOverview(){
    const levels=['Low','Medium','High','Not assessed'];
    const counts=levels.map(r=>records.filter(x=>x.risk===r).length);
    $('view').innerHTML=`<section class="banner"><span class="eyebrow">CREDIT MANAGEMENT</span><h2>Welcome, ${safe(user.display_name||roleNames[user.role])}.</h2><p>${user.role==='manager'?'Monitor portfolio risk and repayment assistance.':'Maintain credit accounts and assess repayment risk.'}</p><button onclick="navigate('Accounts')">View customer accounts ↗</button></section>
    <div class="stats">${stat('Customers',records.length)}${stat('Low risk',counts[0],badge('Low'))}${stat('Medium risk',counts[1],badge('Medium'))}${stat('High risk',counts[2],badge('High'))}</div>
    <div class="two" style="margin-top:15px"><section class="panel"><h2>Risk distribution</h2>${levels.map((r,i)=>`<div class="riskrow">${badge(r)}<div class="riskline"><i style="width:${counts[i]/Math.max(records.length,1)*100}%"></i></div><strong>${counts[i]}</strong></div>`).join('')}</section><section class="panel"><h2>Assessment coverage</h2><div class="risknum">${records.length-counts[3]} / ${records.length}</div><p>Customers with a current assessment.</p><button class="secondary" onclick="navigate('${user.role==='manager'?'Model analytics':'Add customer'}')">${user.role==='manager'?'Model analytics':'Add customer'} ↗</button></section></div>
    <section class="panel"><h2>Accounts requiring review</h2>${accountTable(records.filter(x=>['High','Not assessed'].includes(x.risk)).slice(0,8))}</section>`;
}
function accountTable(rows){return rows.length?`<div class="tablewrap"><table><thead><tr><th>Account</th><th>Customer</th><th>Risk</th><th>Probability</th><th>Outstanding</th><th>Action</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${code(r.id)}</td><td><strong>${safe(r.name)}</strong></td><td>${badge(r.risk)}</td><td>${pct(r.probability)}</td><td>${money(r.exposure)}</td><td><button onclick="openCustomer(${Number(r.id)})">Review ↗</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">No matching accounts.</p>';}
function renderAccounts(){
    $('view').innerHTML=`<section class="panel"><div class="subhead"><h2>Account directory</h2>${user.role==='officer'?'<button onclick="navigate(\'Add customer\')">＋ Add customer</button>':''}</div><div class="actions"><input class="search" id="search" placeholder="Search name or account ID"><select id="riskFilter" style="width:auto"><option value="">All risks</option>${['Low','Medium','High','Not assessed'].map(x=>`<option>${x}</option>`).join('')}</select></div><div id="accountTable">${accountTable(records)}</div></section>`;
    const filter=()=>{const s=$('search').value.toLowerCase(),r=$('riskFilter').value;$('accountTable').innerHTML=accountTable(records.filter(x=>(x.name.toLowerCase().includes(s)||code(x.id).toLowerCase().includes(s))&&(!r||x.risk===r)));};
    $('search').oninput=filter;$('riskFilter').onchange=filter;
}

// 3. Customer and officer forms.
function field(label,name,value='',type='number',attrs='',hint=''){
    return `<label>${label}<input name="${name}" type="${type}" value="${safe(value)}" ${attrs} required>${hint?`<small class="hint">${hint}</small>`:''}</label>`;
}
function selectField(label,name,options,value){return `<label>${label}<select name="${name}">${options.map(([v,t])=>`<option value="${v}" ${Number(value)===v?'selected':''}>${t}</option>`).join('')}</select></label>`;}
function renderCustomerForm(c=null){
    const v=k=>c?.[k]??'';
    $('view').innerHTML=`${c?`<button class="link" onclick="openCustomer(${c.id})">← Back to account</button>`:''}<section class="panel"><h2>${c?'Edit customer details':'Create customer account'}</h2><form id="customerForm"><h3>Personal details</h3><div class="fields">${field('Full name','name',v('name'),'text','maxlength="100"')}${field('Age','age',v('age'),'number','min="18" max="120"')}${selectField('Education','education',[[1,'Graduate school'],[2,'University'],[3,'High school'],[4,'Other']],c?.education??2)}${selectField('Marital status','marriage',[[1,'Married'],[2,'Single'],[3,'Other']],c?.marriage??2)}</div>
    <h3>Credit information (NT$)</h3><div class="fields">${field('Credit card limit','credit_limit',v('credit_limit'),'number','min="0.01" max="9999999999" step="0.01"','Maximum approved credit amount.')}${field('Outstanding balance','exposure',v('exposure'),'number','min="0" max="9999999999" step="0.01"','Total unpaid credit card balance.')}<label>Credit utilization<input id="utilization" readonly><small class="hint">Outstanding balance divided by credit limit.</small></label></div>
    <h3>Repayment history</h3><label class="checkline"><input id="ready" type="checkbox" ${c?.history_ready?'checked':''}> Verified historical repayment information is available</label><div id="historyInputs" class="fields">${selectField('Longest repayment delay','max_delay',[[-2,'No consumption (-2)'],[-1,'Paid duly (-1)'],[0,'No recorded delay (0)'],...Array.from({length:9},(_,i)=>[i+1,`${i+1} month${i?'s':''}`])],c?.max_delay??0)}${field('Historical payment percentage (%)','payment_pct',c?.payment_ratio==null?'':Number(c.payment_ratio)*100,'number','min="0" max="100" step="any"','Enter the verified percentage, e.g. 25 for 25%.')}</div><p class="muted">Use verified bank records for the historical inputs. If unavailable, save the account without an assessment.</p><button type="submit" class="submit">Save customer &amp; assess risk ↗</button><p id="formStatus" class="form-status"></p></form></section>`;
    const form=$('customerForm');
    const update=()=>{const limit=Number(form.elements.credit_limit.value);$('utilization').value=limit>0?pct(Number(form.elements.exposure.value)/limit):'—';$('historyInputs').hidden=!$('ready').checked;form.elements.payment_pct.disabled=!$('ready').checked;form.elements.max_delay.disabled=!$('ready').checked;};
    form.oninput=update;update();
    form.onsubmit=async e=>{e.preventDefault();const done=busy(form.querySelector('button[type=submit]'),'Saving…');const d=Object.fromEntries(new FormData(form));const ready=$('ready').checked;
        const body={name:d.name,age:Number(d.age),education:Number(d.education),marriage:Number(d.marriage),credit_limit:Number(d.credit_limit),exposure:Number(d.exposure),history_ready:ready,max_delay:ready?Number(d.max_delay):null,payment_ratio:ready?Number(d.payment_pct)/100:null};
        try{const result=await api(c?`customers/${c.id}/edit`:'customers',body);await openCustomer(c?c.id:result.id);status(result.message);}catch(error){$('formStatus').textContent=error.message;}finally{done();}
    };
}
function renderOfficers(officers){
    $('view').innerHTML=`<section class="panel"><h2>Create officer profile</h2><form id="officerForm"><div class="fields">${field('Full name','name','','text','maxlength="100"')}${field('Email address','email','','email','maxlength="150"')}</div><button>Create officer</button><p id="formStatus" class="form-status"></p></form></section><section class="panel"><h2>Officer directory</h2><div class="tablewrap"><table><thead><tr><th>ID</th><th>Name</th><th>Email</th></tr></thead><tbody>${officers.map(o=>`<tr><td>${o.id}</td><td>${safe(o.display_name)}</td><td>${safe(o.email)}</td></tr>`).join('')}</tbody></table></div></section>`;
    $('officerForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,done=busy(form.querySelector('button'),'Creating…');try{await api('officers',Object.fromEntries(new FormData(form)));await navigate('Officer accounts');status('Officer created.');}catch(error){$('formStatus').textContent=error.message;}finally{done();}};
}

// 4. Customer assessment and repayment recommendations.
async function openCustomer(id){
    const request=++version;if(!user)return;page=user.role==='customer'?'Overview':'Accounts';sidebar();$('pageTitle').textContent=user.role==='customer'?'Overview':'Customer assessment';$('view').textContent='Loading…';status('');window.scrollTo(0,0);
    try{const data=await api('customers/'+id);if(request===version)renderCustomer(data);}catch(error){if(request===version){$('view').innerHTML='';status(error.message,true);}}
}
function recommendations(c){
    const advice=[];
    if(Number(c.exposure)/Number(c.credit_limit)>.7)advice.push('Limit additional credit card spending where possible.');
    if(c.history_ready&&c.max_delay>0)advice.push('Set reminders and make payments before the due date.');
    if(c.history_ready&&c.payment_ratio<.5)advice.push('Review unpaid balances and discuss a manageable repayment schedule.');
    if(!c.history_ready)advice.push('Ask the bank to review your repayment records before assessment.');
    advice.push('Use the repayment planner to explore an affordable monthly payment.');
    return advice.map(x=>`<p>↗ ${safe(x)}</p>`).join('');
}
function renderCustomer(data){
    const c=data.customer,id=Number(c.id),p=data.predictions.find(x=>x.revision===c.revision),risk=p?p.risk:'Not assessed';
    const officer=user.role==='officer', manager=user.role==='manager', customer=user.role==='customer';
    $('view').innerHTML=`${customer?'':'<button class="link" onclick="navigate(\'Accounts\')">← All accounts</button>'}<section class="banner"><span class="eyebrow">CREDIT ACCOUNT · ${code(id)}</span><h2>${customer?'Welcome, ':''}${safe(c.name)}</h2><div class="actions">${officer?`<button onclick="openEdit(${id})">Edit customer details</button>`:''}${manager?`<button class="secondary" onclick="archiveCustomer(${id})">Archive / delete account</button>`:''}</div><div class="grid" style="margin-top:16px">${stat('Credit limit',money(c.credit_limit))}${stat('Outstanding balance',money(c.exposure))}${stat('Credit utilization',pct(Number(c.exposure)/Number(c.credit_limit)))}</div></section>
    <div class="two"><section class="panel"><h2>Next-month default risk</h2><div class="riskcenter">${p?`<div class="gauge"><i style="--angle:${Number(p.probability)*180-90}deg"></i></div>`:''}<div class="risknum">${p?pct(p.probability):'—'}</div>${badge(risk)}</div><p>${p?'Estimated probability, not a confirmed default.':c.history_ready?'Awaiting assessment.':'Awaiting verified repayment history.'}</p>${officer?`<button class="wide" id="predictButton" ${c.history_ready?'':'disabled'} onclick="runPrediction(${id})">Assess credit risk ↗</button>`:''}</section><section class="panel"><h2>Repayment recommendations</h2>${recommendations(c)}${customer?'<button class="wide" onclick="navigate(\'Repayment planner\')">Explore repayment options</button>':''}</section></div>
    ${riskTracker(data.predictions,c.revision)}
    <section class="panel"><div class="subhead"><h2>Latest six recorded months</h2>${officer?`<button class="secondary" onclick="openPayment(${id})">＋ Add payment record</button>`:''}</div>${chart(data.payments.slice(-6))}<h3>Payment history · ${data.payments.length} records</h3>${paymentTable(data.payments,id)}</section>`;
}
async function openEdit(id){try{const data=await api('customers/'+id);$('pageTitle').textContent='Edit customer';renderCustomerForm(data.customer);}catch(error){status(error.message,true);}}
async function archiveCustomer(id){if(!confirm('Archive this account? Unused accounts will be deleted; financial history will be retained.'))return;try{const r=await api('customers/'+id+'/archive',{});await navigate('Accounts');status(r.message);}catch(error){status(error.message,true);}}
async function runPrediction(id){const done=busy($('predictButton'),'Assessing…');try{await api('predict/'+id,{});await openCustomer(id);status('Assessment saved.');}catch(error){status(error.message,true);}finally{done();}}
function riskTracker(predictions,revision){
    const live=predictions.slice().reverse();
    if(live.length<2)return '<section class="panel"><h2>Risk improvement tracker</h2><p class="empty">Two completed assessments are needed for a comparison.</p></section>';
    const previous=live[live.length-2],latest=live[live.length-1],change=(Number(latest.probability)-Number(previous.probability))*100;
    const points=live.map((p,i)=>[36+i*288/(live.length-1),112-Number(p.probability)*94]);
    const path=points.map(p=>p.join(',')).join(' ');
    const trend=change<0?'Risk decreased':change>0?'Risk increased':'No change in risk';
    return `<section class="panel"><div class="subhead"><h2>Risk improvement tracker</h2><span class="delta ${change<0?'decrease':change>0?'increase':''}">${trend} · ${Math.abs(change).toFixed(2)} pp</span></div><div class="two tracker-cards">${stat('Previous assessment',pct(previous.probability),badge(previous.risk))}${stat('Latest assessment',pct(latest.probability),badge(latest.risk))}</div><svg class="risk-trend" viewBox="0 0 350 140" role="img" aria-label="Prediction history in chronological order">${[0,25,50,75,100].map(n=>`<line x1="36" y1="${112-n*.94}" x2="324" y2="${112-n*.94}" stroke="#e5dfed"/><text x="30" y="${115-n*.94}" text-anchor="end">${n}%</text>`).join('')}<polyline points="${path}" fill="none" stroke="#9068c8" stroke-width="2.5" stroke-linejoin="round"/>${points.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#9068c8"><title>${pct(live[i].probability)}</title></circle>`).join('')}<text x="36" y="132">Oldest shown</text><text x="324" y="132" text-anchor="end">Latest</text></svg><p class="muted">Compares the last two completed assessments in percentage points. ${latest.revision!==revision?"A new assessment is pending. ":""}Changes are estimates, not proof of repayment.</p></section>`;
}

function chart(payments){if(!payments.length)return '<p class="empty">No payment records available.</p>';const max=Math.max(1,...payments.flatMap(p=>[Number(p.bill),Number(p.paid)]));return `<div class="chart paymentchart">${payments.map(p=>`<div class="month"><div class="barpair"><i title="Bill ${money(p.bill)}" style="height:${Math.max(0,Number(p.bill)/max*100)}%"></i><i title="Paid ${money(p.paid)}" style="height:${Math.max(0,Number(p.paid)/max*100)}%"></i></div><small>${safe(String(p.month_date).slice(0,7))}</small></div>`).join('')}</div><p class="legend"><b>■ Bill</b> &nbsp; <em>■ Paid</em></p>`;}

// 5. Payment CRUD.
function paymentTable(payments,cid){
    if(!payments.length)return '<p class="empty">No payment history yet.</p>';
    const staff=user.role==='officer';
    return `<div class="tablewrap"><table><thead><tr><th>Month</th><th>Bill amount</th><th>Paid amount</th><th>Delay</th>${staff?'<th>Actions</th>':''}</tr></thead><tbody>${payments.map(p=>`<tr><td>${safe(String(p.month_date).slice(0,7))}</td><td>${money(p.bill)}</td><td>${money(p.paid)}</td><td>${p.delay_months} months</td>${staff?`<td><button onclick="openPayment(${cid},${p.id})">Edit</button> <button class="danger-text" onclick="removePayment(${cid},${p.id})">Delete</button></td>`:''}</tr>`).join('')}</tbody></table></div>`;
}
async function openPayment(cid,pid=0){
    try{const data=await api('customers/'+cid);const p=data.payments.find(x=>x.id===pid);const now=new Date(),max=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');$('pageTitle').textContent=pid?'Edit payment':'Add payment';
        $('view').innerHTML=`<button class="link" onclick="openCustomer(${cid})">← Back to account</button><section class="panel"><h2>${pid?'Correct':'Record'} monthly payment · ${safe(data.customer.name)}</h2><p>Choose a month without an existing record, or edit an existing record below.</p><form id="paymentForm"><div class="fields">${field('Payment month','month',p?String(p.month_date).slice(0,7):'','month',`max="${max}"`)}${field('Bill amount (NT$)','bill',p?.bill??'','number','min="0" max="9999999999" step="0.01"')}${field('Amount paid (NT$)','paid',p?.paid??'','number','min="0" max="9999999999" step="0.01"')}${field('Delay in months','delay_months',p?.delay_months??0,'number','min="0" max="9" step="1"')}</div><button type="submit">Save payment</button><p class="form-status" id="formStatus"></p></form><p class="muted">Updating payment history requires a fresh review of the historical assessment inputs.</p>${paymentTable(data.payments,cid)}</section>`;
        const form=$('paymentForm');form.onsubmit=async e=>{e.preventDefault();const done=busy(form.querySelector('button[type=submit]'),'Saving…'),d=Object.fromEntries(new FormData(form));try{const r=await api('customers/'+cid+'/payments'+(pid?'/'+pid:''),{month_date:d.month+'-01',bill:Number(d.bill),paid:Number(d.paid),delay_months:Number(d.delay_months)});await openCustomer(cid);status(r.message);}catch(error){$('formStatus').textContent=error.message;}finally{done();}};window.scrollTo(0,0);
    }catch(error){status(error.message,true);}
}
async function removePayment(cid,pid){if(!confirm('Delete this incorrect payment record?'))return;try{const r=await api('customers/'+cid+'/payments/'+pid,undefined,'DELETE');await openCustomer(cid);status(r.message);}catch(error){status(error.message,true);}}

// 6. Private budget planner. Values stay in this browser, not in MySQL.
function renderPlanner(){
    $('view').innerHTML=`<section class="banner"><h2>Plan your repayments.</h2><p>Understand what fits your monthly budget.</p></section><section class="panel"><h2>Personal budget</h2><p class="muted">Your income and expenses are not stored or sent to the bank.</p><form id="budgetForm"><div class="fields">${field('Monthly income','income','','number','min="0" step="0.01"','Total monthly income.')}${field('Essential expenses','expenses','','number','min="0" step="0.01"','Rent, food, transport and other essential costs.')}${field('Current monthly repayment','repayment','','number','min="0" step="0.01"')}${field('Proposed monthly repayment','alternative','','number','min="0" step="0.01"')}</div><button class="wide">Calculate affordability</button></form><div id="budgetResult"></div></section>`;
    $('budgetForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const available=Number(d.income)-Number(d.expenses),current=available-Number(d.repayment),alternative=available-Number(d.alternative);$('budgetResult').innerHTML=`<div class="stats" style="margin-top:15px">${stat('Available before repayment',money(available))}${stat('Current balance',money(current))}${stat('Proposed balance',money(alternative))}${stat('Budget result',alternative>=0?'Within budget':'Shortfall')}</div><p class="note-box">${current<0?'Your current payment exceeds your budget. Consider requesting repayment assistance.':'Keep a reserve for unexpected expenses.'} Actual repayment terms require bank approval.</p><button class="secondary" onclick="navigate('Assistance requests')">Request repayment assistance</button>`;};
}

// 7. Customer requests, officer reviews, manager monitors.
function renderAssistance(rows){
    const customer=user.role==='customer',officer=user.role==='officer';
    $('view').innerHTML=`${customer?`<section class="panel"><h2>Request repayment assistance</h2><p>Share only the payment amounts you wish the bank to review.</p><form id="requestForm"><div class="fields">${field('Current monthly payment','current_payment','','number','min="0.01" max="9999999999" step="0.01"')}${field('Requested monthly payment','requested_payment','','number','min="0" max="9999999999" step="0.01"')}</div><label>Reason<textarea name="reason" maxlength="500" required placeholder="Describe your request without sensitive personal details."></textarea></label><button class="submit">Submit request</button></form></section>`:''}<section class="panel"><h2>${customer?'Your requests':'Repayment assistance requests'}</h2>${rows.length?rows.map(r=>`<article class="request-item"><div class="subhead"><strong>${safe(r.name)} · ${code(r.customer_id)}</strong>${badge(r.status)}</div><p>Current payment: ${money(r.current_payment)} · Requested: ${money(r.requested_payment)}</p><p>${safe(r.reason)}</p>${r.response?`<p><strong>Bank response:</strong> ${safe(r.response)}</p>`:''}${officer&&r.status==='Pending'?`<form class="reviewForm" data-id="${r.id}"><label>Outcome<select name="status"><option>Reviewed</option><option>Declined</option></select></label><label>Response<textarea name="response" required maxlength="500"></textarea></label><button class="submit">Save response</button></form>`:''}</article>`).join(''):'<p class="empty">No requests yet.</p>'}<p class="muted">A review is not approval of a new repayment contract.</p></section>`;
    if(customer)$('requestForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,done=busy(form.querySelector('button'),'Submitting…'),d=Object.fromEntries(new FormData(form));try{const r=await api('assistance',{current_payment:Number(d.current_payment),requested_payment:Number(d.requested_payment),reason:d.reason});await navigate('Assistance requests');status(r.message);}catch(error){status(error.message,true);}finally{done();}};
    document.querySelectorAll('.reviewForm').forEach(form=>form.onsubmit=async e=>{e.preventDefault();const done=busy(form.querySelector('button'),'Saving…');try{const r=await api('assistance/'+form.dataset.id,Object.fromEntries(new FormData(form)));await navigate('Assistance requests');status(r.message);}catch(error){status(error.message,true);}finally{done();}});
}

// 8. Model analytics: fixed threshold; historical notebook results kept separate.
function renderModel(m){
    const matrix=(title,values)=>`<section class="panel"><h2>${title}</h2><div class="tablewrap"><table class="matrix"><thead><tr><th>Actual / Predicted</th><th>No default</th><th>Default</th></tr></thead><tbody><tr><th>No default</th><td>${values[0][0]}</td><td>${values[0][1]}</td></tr><tr><th>Default</th><td>${values[1][0]}</td><td>${values[1][1]}</td></tr></tbody></table></div></section>`;
    $('view').innerHTML=`<section class="banner"><span class="eyebrow">MODEL ANALYTICS</span><h2>Cost-sensitive credit decisions</h2><div class="two">${stat('Current decision threshold',pct(m.threshold),'<small>Fixed · Not editable</small>')}${stat('Early warning band','20% – below 40%')}</div></section><section class="panel"><h2>Training evaluation — earlier experiment</h2><p>The available notebook used a different feature set and selected a 39% threshold. The current assessment uses 40%. Evaluation results for the current model are not yet verified.</p><div class="stats">${stat('Selected classifier','Random Forest')}${stat('Validation threshold',pct(m.study_threshold))}${stat('Validation cost','3,341 units')}${stat('Test accuracy','66.9%')}</div></section><div class="two">${matrix('Test confusion matrix at 39%',m.confusion)}${matrix('Assumed cost matrix (units)',m.cost_matrix)}</div><section class="panel"><h2>Classifier comparison</h2><p class="muted">Validation accuracy, recall and F1 at 50%; optimized thresholds and costs shown separately.</p><div class="tablewrap"><table><thead><tr><th>Classifier</th><th>Accuracy</th><th>Recall</th><th>F1</th><th>Best threshold</th><th>Validation cost</th></tr></thead><tbody>${m.classifiers.map(x=>`<tr><td>${x[0]}</td><td>${pct(x[1])}</td><td>${pct(x[2])}</td><td>${pct(x[3])}</td><td>${pct(x[4])}</td><td>${x[5]}</td></tr>`).join('')}</tbody></table></div></section><section class="panel"><h2>Test cost comparison</h2><p>Cost = false alarms × 1 + missed defaults × 5. These are assumed cost units, not actual monetary losses.</p>${m.test_costs.map(x=>`<div class="riskrow"><span>${x[0]}</span><div class="riskline"><i style="width:${x[1]/6635*100}%"></i></div><strong>${x[1]}</strong></div>`).join('')}<p>Earlier experiment: 39% reduced test cost by 71 units compared with 50%. The current model’s 40% optimum is not verified by this notebook.</p></section>`;
}
