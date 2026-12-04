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

async function api(path, data) {
    const response = await fetch('/api/'+path, {
        method: data === undefined ? 'GET' : 'POST',
        headers: {'Content-Type':'application/json', ...(selectedId ? {'X-Demo-Role':role,'X-Demo-Id':String(selectedId)} : {})},
        ...(data === undefined ? {} : {body:JSON.stringify(data)})
    });
    const result = await response.json();
    if (!response.ok) {
        throw Error(typeof result.detail==='string' ? result.detail : Array.isArray(result.detail) ? result.detail.map(x=>x.msg).join('; ') : 'Request failed.');
    }
    return result;
}
function screen(name) {
    version++;
    ['landing','selection','signup','dashboard'].forEach(id => $(id).hidden=id!==name);
    document.body.classList.toggle('in-dashboard',name==='dashboard');
    window.scrollTo(0,0);
}
function showLanding(){screen('landing');}
async function showWorkspace(preselect=0){
    user=null;selectedId=0;records=[];screen('selection');$('selectionError').textContent='';
    $('profileSelect').innerHTML='<option value="">Loading profiles…</option>';
    try{profiles=await api('profiles');chooseRole('customer');if(preselect)$('profileSelect').value=String(preselect);}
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
const menus={manager:[['Overview','◈'],['Accounts','▤'],['Add customer','＋'],['Officer accounts','◎']],officer:[['Overview','◈'],['Accounts','▤'],['Add customer','＋']],customer:[['Overview','◈'],['Repayment planner','◷']]};
function sidebar(){ $('sideNav').innerHTML=menus[user.role].map(([name,icon])=>`<button class="navitem ${page===name?'active':''}" onclick="navigate('${name}')"><span>${icon}</span>${name}</button>`).join(''); }
async function navigate(name){
    if(!user)return;
    const request=++version;page=name;sidebar();$('pageTitle').textContent=name;status('');$('view').innerHTML='<p class="empty">Loading…</p>';window.scrollTo(0,0);
    try{
        if(name==='Add customer'){renderCustomerForm($('view'),false);return;}
        if(name==='Officer accounts'){const officers=await api('officers');if(request===version)renderOfficers(officers);return;}
        records=await api('customers');if(request!==version)return;
        if(user.role==='customer'){
            if(!records.length){$('view').innerHTML='<div class="panel">No customer profile found. Switch workspace and select another customer.</div>';return;}
            if(name==='Repayment planner'){renderPlanner(records[0]);return;}
            await openCustomer(records[0].id);return;
        }
        if(name==='Accounts'){renderAccounts();return;}
        renderOverview();
    }catch(error){if(request===version){$('view').innerHTML='';status(error.message,true);}}
}
function stat(label,value,extra=''){return `<article><small>${safe(label)}</small><h2>${safe(value)}</h2>${extra}</article>`;}
function renderOverview(){
    const counts=['Low','Medium','High','Not assessed'].map(r=>records.filter(x=>x.risk===r).length);
    $('view').innerHTML=`<section class="banner"><span class="eyebrow">PORTFOLIO INTELLIGENCE</span><h2>Welcome, ${safe(roleNames[user.role])}.</h2><p>Review customer credit risk, create accounts and understand the factors behind predictions.</p><button onclick="navigate('Accounts')">View customer accounts ↗</button></section>
    <div class="stats">${stat('Customer records',records.length)}${stat('Low risk',counts[0],badge('Low'))}${stat('Medium risk',counts[1],badge('Medium'))}${stat('High risk',counts[2],badge('High'))}</div>
    <div class="two" style="margin-top:15px"><section class="panel"><h2>Risk distribution</h2>${['Low','Medium','High','Not assessed'].map((r,i)=>`<div class="riskrow">${badge(r)}<div class="riskline"><i style="width:${counts[i]/Math.max(records.length,1)*100}%"></i></div><strong>${counts[i]}</strong></div>`).join('')}</section><section class="panel"><h2>Assessment coverage</h2><div class="risknum">${records.length-counts[3]} / ${records.length}</div><p>Customers with a saved prediction. Illustrative demo results are included and clearly labeled. Reassess accounts to obtain live Render predictions.</p><button class="secondary" onclick="navigate('Add customer')">＋ Add customer</button></section></div>
    <section class="panel"><div class="subhead"><h2>Customers to review</h2><button class="secondary" onclick="navigate('Accounts')">All accounts</button></div>${accountTable(records.filter(x=>x.risk==='High'||x.risk==='Not assessed').slice(0,6))}</section>`;
}
function accountTable(rows){return rows.length?`<div class="tablewrap"><table><thead><tr><th>Account</th><th>Customer</th><th>Risk</th><th>Probability</th><th>Outstanding</th><th>Action</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${code(r.id)}</td><td><strong>${safe(r.name)}</strong><br><small>${safe(r.email||'No directory email')}</small></td><td>${badge(r.risk)}</td><td>${pct(r.probability)}<br><small>${safe(r.source||"No prediction")}</small></td><td>${money(r.exposure)}</td><td><button onclick="openCustomer(${Number(r.id)})">Review ↗</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">No matching customers.</p>';}
function renderAccounts(){ $('view').innerHTML=`<section class="panel"><div class="subhead"><h2>Account directory · ${records.length}</h2><button onclick="navigate('Add customer')">＋ Add customer</button></div><input class="search" id="search" placeholder="Search name, email or account ID" aria-label="Search accounts"><div id="accountTable">${accountTable(records)}</div></section>`;$('search').oninput=()=>{const s=$('search').value.toLowerCase();$('accountTable').innerHTML=accountTable(records.filter(r=>[r.name,r.email,code(r.id),r.risk].some(x=>String(x||'').toLowerCase().includes(s))));};}

// 3. Customer registration and officer creation
function field(label,name,value='',type='number',attributes=''){return `<label>${label}<input name="${name}" type="${type}" value="${safe(value)}" ${attributes} required></label>`;}
function profileFields(){return field('Full name','name','','text','maxlength="100"')+field('Email address','email','','email','maxlength="150" autocomplete="email"');}
function customerFields(c=null){
    const val=(key,fallback)=>c?c[key]:fallback;
    const select=(name,label,options,selected)=>`<label>${label}<select name="${name}">${options.map(([v,t])=>`<option value="${v}" ${Number(selected)===v?'selected':''}>${t}</option>`).join('')}</select></label>`;
    return `<h3>${c?'Personal details':'Personal details'}</h3><div class="fields">${c?field('Full name','name',c.name,'text','maxlength="100"'):profileFields()}${field('Age','age',val('age',30),'number','min="18" max="120"')}${select('education','Education',[[1,'Graduate school'],[2,'University'],[3,'High school'],[4,'Other']],val('education',2))}${select('marriage','Marital status',[[1,'Married'],[2,'Single'],[3,'Other']],val('marriage',2))}</div>
    <h3>Credit details (demonstration NT$)</h3><div class="fields">${field('Credit limit','credit_limit',val('credit_limit',60000),'number','min="1" step="0.01"')}${field('Outstanding balance','exposure',val('exposure',30000),'number','min="0" step="0.01"')}${field('Maximum delay (months / dataset code)','max_delay',val('max_delay',1),'number','min="-2" max="9"')}${field('Payment ratio (e.g. 0.25 = 25%)','payment_ratio',val('payment_ratio',0.25),'number','min="0" max="100" step="any"')}<label>Calculated utilization<input id="utilization" readonly value="${c?pct(c.utilization):'50%'}" tabindex="-1"></label></div>
    <h3>Repayment budget</h3><div class="fields">${field('Monthly income','income',val('income',40000),'number','min="0" step="0.01"')}${field('Monthly essential expenses','expenses',val('expenses',20000),'number','min="0" step="0.01"')}${field('Current monthly repayment','repayment',val('repayment',10000),'number','min="0" step="0.01"')}</div>`;
}
function showSignup(){screen('signup');renderCustomerForm($('signupForm'),true);}
function renderCustomerForm(target,publicForm){
    target.innerHTML=`<section class="${publicForm?'':'panel'}">${publicForm?'':'<h2>Create customer account</h2><p>Save the customer and credit details, then automatically request a Render prediction.</p>'}<form id="customerForm">${customerFields()}<button class="submit" type="submit">Create account &amp; assess risk ↗</button><p class="form-status" id="formStatus" role="status"></p></form></section>`;
    const form=$('customerForm');
    form.oninput=()=>{$('utilization').value=Number(form.elements.credit_limit.value)>0?pct(Number(form.elements.exposure.value)/Number(form.elements.credit_limit.value)):'—';};
    form.onsubmit=async event=>{
        event.preventDefault();const done=busy(form.querySelector('button'),'Saving & assessing…');const info=$('formStatus');info.textContent='Render may take time to start. Do not submit twice.';
        const data=Object.fromEntries(new FormData(form));for(const key of Object.keys(data))if(!['name','email'].includes(key))data[key]=Number(data[key]);
        try{const result=await api(publicForm?'signup':'customers',data);if(publicForm){await showWorkspace(result.id);$('selectionError').textContent=result.message+' Select your new profile and open the dashboard.';}else if(user){await openCustomer(result.id);status(result.message);}}
        catch(error){info.textContent=error.message;info.className='form-status error';}finally{done();}
    };
}
function renderOfficers(officers){
    $('view').innerHTML=`<section class="banner"><span class="eyebrow">TEAM MANAGEMENT</span><h2>Manage your officer team.</h2><p>Only managers can register officer accounts.</p></section><section class="panel"><h2>Create officer</h2><form id="officerForm"><div class="fields">${profileFields()}</div><button type="submit">＋ Create officer</button><p id="officerStatus" role="status"></p></form></section><section class="panel"><h2>Officer directory</h2><div class="tablewrap"><table><thead><tr><th>ID</th><th>Name</th><th>Email</th></tr></thead><tbody>${officers.map(o=>`<tr><td>${o.id}</td><td>${safe(o.display_name||'Officer')}</td><td>${safe(o.email)}</td></tr>`).join('')}</tbody></table></div></section>`;
    $('officerForm').onsubmit=async event=>{event.preventDefault();const form=event.currentTarget,done=busy(form.querySelector('button'),'Creating…');try{await api('officers',Object.fromEntries(new FormData(form)));await navigate('Officer accounts');status('Officer account created.');}catch(error){$('officerStatus').textContent=error.message;}finally{done();}};
}

// 4. Prediction, customer overview and model explanations
async function openCustomer(id){
    const request=++version;if(!user)return;
    page=user.role==='customer'?'Overview':'Accounts';sidebar();$('pageTitle').textContent=user.role==='customer'?'Overview':'Customer assessment';$('view').innerHTML='<p class="empty">Loading customer…</p>';status('');window.scrollTo(0,0);
    try{const data=await api('customers/'+id);if(request===version)renderCustomer(data);}catch(error){if(request===version){$('view').innerHTML='';status(error.message,true);}}
}
function renderCustomer(data){
    const c=data.customer,p=data.predictions[0],id=Number(c.id),risk=p?p.risk:'Not assessed';
    const insights=[`Maximum repayment delay: ${c.max_delay} (dataset status code).`,`Credit utilization: ${pct(c.utilization)}.`,`Historical payment ratio: ${pct(c.payment_ratio)}.`];
    $('view').innerHTML=`${user.role==='customer'?'':'<button class="link" onclick="navigate(\'Accounts\')">← All accounts</button>'}<section class="banner"><span class="eyebrow">CREDIT ACCOUNT · ${code(id)}</span><h2>${user.role==='customer'?'Welcome, ':''}${safe(c.name)}</h2><p>Understand your financial profile and next-month repayment risk.</p>${user.role==='customer'?'':`<button class="edit-action" onclick="openEdit(${id})">✎ Edit customer details</button>`}<div class="grid">${stat('Credit limit',money(c.credit_limit))}${stat('Outstanding balance',money(c.exposure))}${stat('Monthly repayment',money(c.repayment))}</div></section>
    <div class="two"><section class="panel"><h2>Predicted next-month default risk</h2><div class="riskcenter">${p?`<div class="gauge" aria-hidden="true"><i style="--angle:${Number(p.probability)*180-90}deg"></i></div>`:''}<div class="risknum">${p?pct(p.probability):'—'}</div>${badge(risk)}</div><p>${p?'Source: '+safe(p.source)+' · High-risk threshold: '+pct(p.threshold_value):'No prediction has been saved for this account.'}</p><button class="wide" id="predictButton" onclick="runPrediction(${id})">${p?'Reassess risk':'Predict default risk'} ↗</button><p class="muted">Low: below half the model threshold; Medium: half to below threshold; High: at or above threshold. Not a confirmed default or CIBIL score.</p></section>
    <section class="panel"><h2>Explainable AI · repayment insights</h2>${insights.map(x=>`<p>↗ ${safe(x)}</p>`).join('')}<div class="note-box">These are observed inputs, not feature importance. Run model sensitivity to see how actual Render predictions respond to hypothetical changes.</div><button class="wide" id="explainButton" onclick="runExplanation(${id})">Explain prediction ↗</button><div id="explanation" role="status"></div></section></div>
    ${riskTracker(data.predictions)}
    <div class="two" style="margin-top:15px"><section class="panel"><h2>Credit profile · model inputs</h2><div class="details-list">${[['Maximum delay',c.max_delay],['Utilization',pct(c.utilization)],['Payment ratio',pct(c.payment_ratio)],['Credit limit',money(c.credit_limit)],['Age',c.age],['Education code',c.education],['Marital code',c.marriage]].map(([k,v])=>`<div><small>${k}</small><strong>${safe(v)}</strong></div>`).join('')}</div><p class="muted">Age, education and marital status are legacy model inputs; fairness has not been established.</p></section><section class="panel"><div class="subhead"><h2>Six-month bills &amp; payments</h2>${user.role==='customer'?'':`<button class="secondary" onclick="openPayment(${id})">＋ Add payment record</button>`}</div>${chart(data.payments)}${paymentTable(data.payments)}<p class="muted">Latest six recorded months, not necessarily consecutive. Existing demo accounts may contain sample history. New records are entered by bank staff.</p></section></div>
    <section class="panel"><div class="subhead"><h2>Repayment affordability</h2><button class="secondary" onclick="openPlanner(${id})">Explore repayment plan</button></div><p>Compare your income, essential expenses and current repayment to explore a manageable budget.</p></section>
    <section class="panel"><h2>Prediction history</h2>${data.predictions.length?`<div class="tablewrap"><table><thead><tr><th>Date</th><th>Probability</th><th>Risk</th><th>Source</th></tr></thead><tbody>${data.predictions.map(x=>`<tr><td>${safe(String(x.created_at).replace('T',' ').slice(0,16))}</td><td>${pct(x.probability)}</td><td>${badge(x.risk)}</td><td>${safe(x.source)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">No predictions yet.</p>'}</section>`;
}
// 5. Edit account and compare real saved Render predictions.
async function openEdit(id){
    const request=++version;status('');
    try{
        const data=await api('customers/'+id);if(request!==version)return;
        $('pageTitle').textContent='Edit customer';
        $('view').innerHTML=`<button class="link" onclick="openCustomer(${id})">← Back to assessment</button><section class="panel"><h2>Update ${safe(data.customer.name)}</h2><p>Correct the customer profile and reassess risk. Directory information and historical payment records remain unchanged.</p><form id="editForm">${customerFields(data.customer)}<button class="submit" type="submit">Save changes &amp; reassess ↗</button><p class="form-status" id="editStatus" role="status"></p></form></section>`;
        const form=$('editForm');window.scrollTo(0,0);
        form.oninput=()=>{$('utilization').value=Number(form.elements.credit_limit.value)>0?pct(Number(form.elements.exposure.value)/Number(form.elements.credit_limit.value)):'—';};
        form.onsubmit=async event=>{
            event.preventDefault();const done=busy(form.querySelector('button[type=submit]'),'Saving & assessing…'),info=$('editStatus');
            info.textContent='Requesting before and after predictions from Render.';
            const values=Object.fromEntries(new FormData(form));for(const key of Object.keys(values))if(key!=='name')values[key]=Number(values[key]);
            try{const result=await api('customers/'+id+'/edit',values);if(request===version){await openCustomer(id);status(result.message);}}
            catch(error){info.textContent=error.message+' Changes were not saved if the assessment failed. Reload to confirm before retrying.';info.className='form-status error';}finally{done();}
        };
    }catch(error){if(request===version)status(error.message,true);}
}
function riskTracker(predictions){
    const live=predictions.filter(p=>p.source==='Render').reverse();
    if(live.length<2)return '<section class="panel"><h2>Risk improvement tracker</h2><p class="empty">At least two live Render predictions are needed for a comparison. Demo scores are excluded.</p></section>';
    const previous=live[live.length-2],latest=live[live.length-1],change=(Number(latest.probability)-Number(previous.probability))*100;
    const points=live.map((p,i)=>[36+i*288/(live.length-1),112-Number(p.probability)*94]);
    const path=points.map(p=>p.join(',')).join(' ');
    const trend=change<0?'Risk decreased':change>0?'Risk increased':'No change in risk';
    return `<section class="panel"><div class="subhead"><h2>Risk improvement tracker</h2><span class="delta ${change<0?'decrease':change>0?'increase':''}">${trend} · ${Math.abs(change).toFixed(2)} pp</span></div><div class="two tracker-cards">${stat('Previous live prediction',pct(previous.probability),badge(previous.risk))}${stat('Latest live prediction',pct(latest.probability),badge(latest.risk))}</div><svg class="risk-trend" viewBox="0 0 350 140" role="img" aria-label="Live prediction history in chronological order">${[0,25,50,75,100].map(n=>`<line x1="36" y1="${112-n*.94}" x2="324" y2="${112-n*.94}" stroke="#e5dfed"/><text x="30" y="${115-n*.94}" text-anchor="end">${n}%</text>`).join('')}<polyline points="${path}" fill="none" stroke="#9068c8" stroke-width="2.5" stroke-linejoin="round"/>${points.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#9068c8"><title>${pct(live[i].probability)}</title></circle>`).join('')}<text x="36" y="132">Oldest shown</text><text x="324" y="132" text-anchor="end">Latest</text></svg><p class="muted">Compares the two most recent live model scores, in percentage points. Chart shows recent live assessments; demo scores are excluded. Changes are estimates, not proof of repayment or a causal effect.</p></section>`;
}
// 6. Monthly payment entry (uses the existing MySQL payments table).
function paymentTable(payments){
    if(!payments.length)return '';
    return `<div class="tablewrap"><table><thead><tr><th>Month</th><th>Bill</th><th>Paid</th><th>Delay (months)</th></tr></thead><tbody>${payments.map(p=>`<tr><td>${safe(String(p.month_date).slice(0,7))}</td><td>${money(p.bill)}</td><td>${money(p.paid)}</td><td>${safe(p.delay_months)}</td></tr>`).join('')}</tbody></table></div>`;
}
async function openPayment(id){
    if(!user||user.role==='customer')return;
    const request=++version;status('');
    try{
        const data=await api('customers/'+id);if(request!==version)return;
        const now=new Date(), month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
        $('pageTitle').textContent='Add payment record';
        $('view').innerHTML=`<button class="link" onclick="openCustomer(${id})">← Back to assessment</button><section class="panel"><h2>Monthly payment · ${safe(data.customer.name)}</h2><p>Enter the bill and amount actually paid for one month (NT$). Save another record for each additional month.</p><form id="paymentForm"><div class="fields">${field('Payment month','month',month,'month','max="'+month+'"')}${field('Bill amount','bill','','number','min="0" max="9999999999.99" step="0.01"')}${field('Paid amount','paid','','number','min="0" max="9999999999.99" step="0.01"')}${field('Delay in months','delay_months',0,'number','min="0" max="120" step="1"')}</div><button class="submit" type="submit">Save payment record</button><p class="form-status" id="paymentStatus" role="status"></p></form><div class="note-box">Payment history does not automatically change ML inputs. Review the credit profile separately using Edit customer details if its model inputs need updating. Existing monthly records are not overwritten.</div>${paymentTable(data.payments)}</section>`;
        window.scrollTo(0,0);
        const form=$('paymentForm');
        form.onsubmit=async event=>{
            event.preventDefault();const done=busy(form.querySelector('button'),'Saving…'),info=$('paymentStatus');
            const values=Object.fromEntries(new FormData(form));
            try{
                const result=await api('customers/'+id+'/payments',{month_date:values.month+'-01',bill:Number(values.bill),paid:Number(values.paid),delay_months:Number(values.delay_months)});
                if(request===version){await openCustomer(id);status(result.message);}
            }catch(error){info.textContent=error.message;info.className='form-status error';}finally{done();}
        };
    }catch(error){if(request===version)status(error.message,true);}
}
function chart(payments){if(!payments.length)return '<p class="empty">No historical payments are stored for this account. New accounts start with no invented history.</p>';const max=Math.max(1,...payments.flatMap(p=>[Number(p.bill),Number(p.paid)]));return `<div class="chart paymentchart">${payments.map(p=>`<div class="month"><div class="barpair"><i title="Bill ${money(p.bill)}" style="height:${Math.max(0,Number(p.bill)/max*100)}%"></i><i title="Paid ${money(p.paid)}" style="height:${Math.max(0,Number(p.paid)/max*100)}%"></i></div><small>${safe(String(p.month_date).slice(0,7))}</small></div>`).join('')}</div><p class="legend"><b>■ Bill</b> &nbsp; <em>■ Paid</em></p>`;}
async function runPrediction(id){const request=version,done=busy($('predictButton'),'Contacting Render…');try{await api('predict/'+id,{});if(request===version){await openCustomer(id);status('Prediction saved successfully.');}}catch(error){if(request===version)status(error.message,true);}finally{done();}}
async function runExplanation(id){const request=version,done=busy($('explainButton'),'Comparing model scenarios…');const out=$('explanation');out.textContent='Running baseline and three hypothetical model queries.';try{const result=await api('explain/'+id,{});if(request!==version)return;out.innerHTML=`<p><strong>Live baseline: ${pct(result.baseline.probability)}</strong></p>${result.scenarios.map(s=>`<div class="explain-row"><strong>${safe(s.label)}</strong>${s.delta==null?`<p>${safe(s.status)}</p>`:`<p>${safe(s.feature)}: ${Number(s.original).toFixed(2)} → ${Number(s.changed).toFixed(2)}<br>New probability: ${pct(s.probability)} · <span class="delta ${s.delta<0?'decrease':'increase'}">${s.delta>0?'+':''}${(s.delta*100).toFixed(2)} pp</span></p>`}</div>`).join('')}<p class="muted">One input changes at a time. These are model sensitivities, not causal effects, SHAP values or guaranteed improvements. No account values are changed.</p>`;}catch(error){if(request===version)out.textContent=error.message;}finally{done();}}

// 7. Simple repayment calculator (simulation only)
async function openPlanner(id){const request=++version;try{const data=await api('customers/'+id);if(request===version)renderPlanner(data.customer);}catch(error){if(request===version)status(error.message,true);}}
function renderPlanner(c){$('pageTitle').textContent='Repayment planner';$('view').innerHTML=`<button class="link" onclick="openCustomer(${Number(c.id)})">← Back to assessment</button><section class="banner"><span class="eyebrow">REPAYMENT RESOLUTION</span><h2>Make room for a better plan.</h2><p>Explore an affordable monthly payment. No loan terms or database records are changed.</p></section><section class="panel"><h2>Monthly budget · ${safe(c.name)}</h2><form id="budgetForm"><div class="fields">${field('Monthly income','income',c.income,'number','min="0" step="0.01"')}${field('Essential expenses','expenses',c.expenses,'number','min="0" step="0.01"')}${field('Current repayment','repayment',c.repayment,'number','min="0" step="0.01"')}${field('Alternative repayment','alternative',Math.max(0,Math.min(Number(c.repayment),Number(c.income)-Number(c.expenses))),'number','min="0" step="0.01"')}</div><button class="wide">Calculate affordability</button></form><div id="budgetResult"></div></section>`;$('budgetForm').onsubmit=event=>{event.preventDefault();const d=Object.fromEntries(new FormData(event.currentTarget));const available=Number(d.income)-Number(d.expenses),current=available-Number(d.repayment),alternative=available-Number(d.alternative);$('budgetResult').innerHTML=`<div class="stats" style="margin-top:15px">${stat('Available before repayment',money(available))}${stat('Current monthly balance',money(current))}${stat('Alternative monthly balance',money(alternative))}${stat('Budget result',alternative>=0?'Affordable':'Shortfall')}</div><div class="note-box">Illustrative budget only. Actual repayment terms require bank approval; interest, fees and other obligations may change the result.</div>`;};}

// Refresh returns to the landing page; no authenticated session is used.
