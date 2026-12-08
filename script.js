'use strict';
// FinTrack: no API, no server, no external libraries.
const $ = id => document.getElementById(id);
const STORAGE_KEY = 'fintrack.v1';
const categories = {income:['Gaji','Elaun','Pendapatan lain'],expense:['Makanan','Minuman','Pengangkutan','Membeli-belah','Bil','Pendidikan','Kesihatan','Lain-lain']};
const rules = [
  [/^(gaji|salary)$/, 'income','Gaji'],
  [/^(elaun|allowance)$/, 'income','Elaun'],
  [/^(duit masuk|pendapatan|income|bonus|upah)$/, 'income','Pendapatan lain'],
  [/^(makan|nasi|sarapan|lunch|dinner|food|makanan)$/, 'expense','Makanan'],
  [/^(minum|air|kopi|teh|drink|minuman)$/, 'expense','Minuman'],
  [/^(minyak|petrol|grab|tambang|bas|parking|transport)$/, 'expense','Pengangkutan'],
  [/^(shopping|baju|kasut|barang)$/, 'expense','Membeli-belah'],
  [/^(bil|elektrik|internet|wifi|topup|top up|sewa)$/, 'expense','Bil'],
  [/^(buku|yuran|alat tulis|pendidikan)$/, 'expense','Pendidikan'],
  [/^(ubat|klinik|kesihatan)$/, 'expense','Kesihatan'],
  [/^(belanja|beli|expense|lain-lain)$/, 'expense','Lain-lain']
];
const money = cents => 'RM ' + (cents/100).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function daysAgo(n){const d = new Date(); d.setDate(d.getDate()-n); return dateKey(d);}
const monthKey = () => dateKey().slice(0,7);
const validCents = n => Number.isSafeInteger(n) && n > 0 && n <= 9999999900;
let storageOK = true;
function load(){
  try {const raw=localStorage.getItem(STORAGE_KEY); if(raw){const data=JSON.parse(raw); if(Array.isArray(data.transactions)&&data.budgets&&typeof data.budgets==='object')return data;}}
  catch(e){storageOK=false;}
  return {transactions:[],budgets:{}};
}
let state=load();
function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));storageOK=true;return true;}catch(e){storageOK=false;toast('Data tidak dapat disimpan dalam browser. Rekod hanya kekal dalam sesi ini.');return false;}}
const savedText = () => storageOK?'berjaya direkodkan':'direkodkan untuk sesi ini sahaja';
const sum = (items,type) => items.filter(t=>t.type===type).reduce((total,t)=>total+t.cents,0);
const balance = () => sum(state.transactions,'income')-sum(state.transactions,'expense');
const monthItems = month => state.transactions.filter(t=>t.date.startsWith(month+'-'));
function periodItems(period){const today=dateKey();return state.transactions.filter(t=>{
  if(period==='today')return t.date===today;
  if(period==='yesterday')return t.date===daysAgo(1);
  if(period==='week')return t.date>=daysAgo(6)&&t.date<=today;
  if(period==='month')return t.date.startsWith(monthKey()+'-')&&t.date<=today;
  return true;
});}
function el(tag,cls,content){const node=document.createElement(tag);if(cls)node.className=cls;if(content!==undefined)node.textContent=content;return node;}
function setText(id,value){$(id).textContent=value;}
let toastTimer;
function toast(message){const node=$('toast');node.textContent=message;node.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.hidden=true,4500);}
function uid(){return globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function addTransaction(type,description,category,cents,date=dateKey()){
  state.transactions.push({id:uid(),type,description,category,cents,date});persist();renderAll();
}
function changeBudget(month,cents){state.budgets[month]=cents;persist();renderAll();}
function showPage(){const requested=location.hash.slice(1);const page=['dashboard','assistant','transactions','budget','reports'].includes(requested)?requested:'dashboard';document.querySelectorAll('.page').forEach(node=>node.hidden=node.id!==page);document.querySelectorAll('.nav-link').forEach(node=>{const active=node.getAttribute('href')==='#'+page;node.classList.toggle('active',active);if(active)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');});renderAll();}
window.addEventListener('hashchange',showPage);
function table(target,items,editable=false){
  target.replaceChildren();if(!items.length){target.append(el('p','empty','No transactions yet.'));return;}
  const wrap=el('div','table-wrap');const tab=el('table');const head=el('thead');const hr=el('tr');
  ['Date','Description','Category','Type','Amount',...(editable?['Actions']:[])].forEach(s=>hr.append(el('th','',s)));head.append(hr);tab.append(head);
  const body=el('tbody');items.forEach(t=>{const row=el('tr');[t.date,t.description,t.category].forEach(s=>row.append(el('td','',s)));
    const type=el('td');type.append(el('span','type-pill '+t.type,t.type==='income'?'Income':'Expense'));row.append(type);
    row.append(el('td',t.type==='income'?'positive':'negative',(t.type==='income'?'+':'−')+money(t.cents)));
    if(editable){const actions=el('td');const edit=el('button','table-btn','Edit');edit.type='button';edit.addEventListener('click',()=>startEdit(t.id));const del=el('button','table-btn delete','Delete');del.type='button';del.addEventListener('click',()=>{if(confirm('Padam transaksi ini?')){state.transactions=state.transactions.filter(x=>x.id!==t.id);if(editing===t.id)resetForm();persist();renderAll();if(storageOK)toast('Transaction deleted.');}});actions.append(edit,del);row.append(actions);}body.append(row);
  });tab.append(body);wrap.append(tab);target.append(wrap);
}
const sorted = items => [...items].reverse().sort((a,b)=>b.date.localeCompare(a.date));
function categoryChart(target,items){target.replaceChildren();const expenses=items.filter(t=>t.type==='expense');const total=sum(expenses,'expense');if(!total){target.append(el('p','empty','No expenses in this period.'));return;}const groups={};expenses.forEach(t=>groups[t.category]=(groups[t.category]||0)+t.cents);Object.entries(groups).sort((a,b)=>b[1]-a[1]).forEach(([name,cents])=>{const row=el('div','category-row');const label=el('div','category-label');label.append(el('span','',name),el('strong','',money(cents)+' · '+Math.round(cents/total*100)+'%'));const track=el('div','category-track');const bar=el('div');bar.style.width=(cents/total*100)+'%';track.append(bar);row.append(label,track);target.append(row);});}
function weeklyChart(){const target=$('weekly-chart');target.replaceChildren();const days=Array.from({length:7},(_,i)=>daysAgo(6-i));const amounts=days.map(day=>sum(state.transactions.filter(t=>t.date===day),'expense'));const max=Math.max(1,...amounts);days.forEach((day,i)=>{const col=el('div','bar-col');const track=el('div','bar-track');const fill=el('div','bar-fill');fill.style.height=(amounts[i]/max*100)+'%';track.append(fill);const label=new Date(day+'T12:00:00').toLocaleDateString('en-MY',{weekday:'short'});col.append(el('small','',money(amounts[i])),track,el('small','',label));target.append(col);});}
function renderDashboard(){setText('balance',money(balance()));setText('income',money(sum(state.transactions,'income')));setText('expenses',money(sum(state.transactions,'expense')));weeklyChart();categoryChart($('category-chart'),periodItems('month'));table($('recent-list'),sorted(state.transactions).slice(0,5));}
function renderTransactions(){const filter=$('tx-filter').value;table($('transaction-list'),sorted(state.transactions.filter(t=>filter==='all'||filter===t.type)),true);}
function renderBudget(){const month=$('budget-month').value||monthKey();const limit=state.budgets[month];const spent=sum(monthItems(month),'expense');setText('budget-limit',limit?money(limit):'—');setText('budget-spent',money(spent));setText('budget-remaining',limit?money(limit-spent):'—');const bar=$('budget-progress');bar.style.width=limit?Math.min(100,spent/limit*100)+'%':'0%';bar.classList.toggle('over',Boolean(limit&&spent>limit));setText('budget-status',!limit?'No budget set for this month.':Math.round(spent/limit*100)+'% of budget used.'+(spent>limit?' Budget exceeded.':''));}
function renderReports(){const items=periodItems($('report-period').value);const inc=sum(items,'income'),exp=sum(items,'expense');setText('report-income',money(inc));setText('report-expenses',money(exp));setText('report-net',money(inc-exp));categoryChart($('report-categories'),items);table($('report-list'),sorted(items));}
function renderAll(){renderDashboard();renderTransactions();renderBudget();renderReports();}
// Manual add / edit transaction.
let editing=null;
function fillCategories(){const select=$('tx-category');select.replaceChildren();categories[$('tx-type').value].forEach(c=>{const opt=el('option','',c);opt.value=c;select.append(opt);});}
function resetForm(){editing=null;$('transaction-form').reset();$('tx-date').value=dateKey();fillCategories();setText('form-title','Add transaction');setText('save-tx','Add transaction');$('cancel-edit').hidden=true;}
function startEdit(id){const tx=state.transactions.find(t=>t.id===id);if(!tx)return;editing=id;$('tx-type').value=tx.type;fillCategories();$('tx-category').value=tx.category;$('tx-description').value=tx.description;$('tx-amount').value=(tx.cents/100).toFixed(2);$('tx-date').value=tx.date;setText('form-title','Edit transaction');setText('save-tx','Save changes');$('cancel-edit').hidden=false;$('tx-description').focus();}
$('tx-type').addEventListener('change',fillCategories);$('cancel-edit').addEventListener('click',resetForm);$('tx-filter').addEventListener('change',renderTransactions);
$('transaction-form').addEventListener('submit',e=>{e.preventDefault();const cents=Math.round(Number($('tx-amount').value)*100);const description=$('tx-description').value.trim();if(!validCents(cents)||!description||!$('tx-date').value)return;const tx={type:$('tx-type').value,description,category:$('tx-category').value,cents,date:$('tx-date').value};if(editing){state.transactions=state.transactions.map(t=>t.id===editing?{...tx,id:editing}:t);persist();renderAll();}else addTransaction(tx.type,tx.description,tx.category,tx.cents,tx.date);resetForm();if(storageOK)toast('Transaction saved.');});
$('budget-month').addEventListener('change',()=>{$('budget-amount').value=state.budgets[$('budget-month').value]?state.budgets[$('budget-month').value]/100:'';renderBudget();});
$('budget-form').addEventListener('submit',e=>{e.preventDefault();const cents=Math.round(Number($('budget-amount').value)*100);if(!validCents(cents)||!$('budget-month').value)return;changeBudget($('budget-month').value,cents);if(storageOK)toast('Budget saved.');});
$('report-period').addEventListener('change',renderReports);
// Keyword chatbot. One amount / transaction per message.
function reply(raw){
  const input=raw.toLowerCase().trim().replace(/\s+/g,' ').replace(/[?!]+$/,'').trim();
  if(/^(hai|hi|hello|help|bantuan)$/.test(input))return 'Contoh: makan RM10, minyak 30, gaji RM1500, belanja 20, baki, belanja hari ini, pendapatan, bajet RM500, semak bajet.';
  if(/^(baki|baki duit|semak baki|balance)$/.test(input))return 'Baki wang kamu ialah '+money(balance())+'.';
  if(/^(bajet|semak bajet|baki bajet|budget)$/.test(input)){const limit=state.budgets[monthKey()];if(!limit)return 'Bajet belum ditetapkan. Contoh: bajet RM500.';const spent=sum(monthItems(monthKey()),'expense');return 'Bajet bulan ini: '+money(limit)+'\nPerbelanjaan: '+money(spent)+'\nBaki bajet: '+money(limit-spent);}
  const query=input.match(/^(?:berapa )?(belanja|perbelanjaan|expenses|pendapatan|income|gaji)(?: (hari ini|hari ni|semalam|minggu ini|minggu ni|bulan ini|bulan ni))?$/);
  if(query){const type=/^(pendapatan|income|gaji)$/.test(query[1])?'income':'expense';const periods={'hari ini':'today','hari ni':'today','semalam':'yesterday','minggu ini':'week','minggu ni':'week','bulan ini':'month','bulan ni':'month'};const period=periods[query[2]]||'all';return 'Jumlah '+(type==='income'?'pendapatan':'perbelanjaan')+' '+(query[2]||'keseluruhan')+': '+money(sum(periodItems(period),type))+'.';}
  // Accept: makan RM10, makan 10, makan 10 ringgit, semalam makan RM10.
  const normalized=input.replace(/^(hari ini|hari ni|tadi) /,'');
  const match=normalized.match(/^(semalam )?([a-z -]+?)\s*(?:rm\s*)?(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(?:ringgit|rm)?$/);
  if(!match)return 'Saya tidak faham arahan itu. Taip satu transaksi sahaja, contohnya makan RM10 atau minyak RM30. Taip bantuan untuk contoh lain.';
  const keyword=match[2].trim();const cents=Math.round(Number(match[3].replace(/,/g,''))*100);
  if(!validCents(cents))return 'Masukkan jumlah yang lebih daripada RM0, dengan maksimum dua tempat perpuluhan.';
  if(/^(bajet|budget)$/.test(keyword)){if(match[1])return 'Bajet chatbot hanya untuk bulan semasa. Gunakan halaman Budget untuk bulan lain.';changeBudget(monthKey(),cents);if($('budget-month').value===monthKey())$('budget-amount').value=cents/100;return 'Bajet bulan ini '+money(cents)+' '+savedText()+'.';}
  const rule=rules.find(r=>r[0].test(keyword));if(!rule)return 'Kata kunci "'+keyword+'" belum dikenali. Cuba makan, minum, minyak, belanja, bil, gaji atau elaun. Rekod khusus boleh ditambah di Transactions.';
  addTransaction(rule[1],keyword.charAt(0).toUpperCase()+keyword.slice(1),rule[2],cents,match[1]?daysAgo(1):dateKey());
  return rule[2]+' '+money(cents)+' '+savedText()+'.\nBaki semasa: '+money(balance())+'.';
}
function message(role,text){const node=el('div','message '+role,text);$('messages').append(node);$('messages').scrollTop=$('messages').scrollHeight;}
$('chat-form').addEventListener('submit',e=>{e.preventDefault();const input=$('chat-input');const raw=input.value.trim();if(!raw)return;message('user',raw);message('bot',reply(raw));input.value='';input.focus();});
$('quick-actions').addEventListener('click',e=>{const button=e.target.closest('button');if(button){$('chat-input').value=button.textContent;$('chat-input').focus();}});
// Initial state.
setText('today-label',new Date().toLocaleDateString('en-MY',{day:'numeric',month:'long',year:'numeric'}));resetForm();$('budget-month').value=monthKey();$('budget-amount').value=state.budgets[monthKey()]?state.budgets[monthKey()]/100:'';message('bot','Hai! Saya FinTrack Assistant. Taip gaji RM1500, makan RM10, minyak RM30 atau baki. Taip bantuan untuk lebih banyak contoh.');showPage();if(!storageOK)toast('LocalStorage tidak dapat dibaca. Semak tetapan browser.');
