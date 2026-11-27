const $ = (id) => document.getElementById(id);
const money = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n || 0));
const today = new Date();
const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const currentMonth = localISO(today).slice(0,7);
const colors = ["#5272ee","#19a77b","#f0a644","#8d72df","#e36b79","#43a6c8","#9aa8bc","#d58a4d"];
const categories = ["Food","Transport","Shopping","Bills","Entertainment","Health","Education","Other"];
let expenses = [], settings = { monthlyIncome: 0 }, budgets = {}, editId = null, categoryChart = null, trendChart = null, toastTimer;

function toast(message, error=false) {
  const el=$("toast"); el.textContent=message; el.className="toast show"+(error?" error":"");
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.className="toast",2800);
}
async function api(url, options={}) {
  const response=await fetch(url,{headers:{"Content-Type":"application/json"},...options});
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||"Something went wrong.");
  return data;
}
function monthExpenses() { const m=$("monthFilter").value; return expenses.filter(x=>x.date.startsWith(m)); }
function totals(list) { return list.reduce((sum,x)=>sum+Number(x.amount),0); }
function categoryTotals(list) { const result={}; list.forEach(x=>result[x.category]=(result[x.category]||0)+Number(x.amount)); return result; }
function safe(text) { return String(text).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function monthLabel() { return new Date($("monthFilter").value+"-02").toLocaleDateString("en-IN",{month:"long",year:"numeric"}); }

async function loadAll() {
  try {
    [expenses,settings,budgets]=await Promise.all([api("/api/expenses"),api("/api/settings"),api("/api/budgets")]);
    renderAll();
    const status=await api("/api/status");
    $("aiStatus").textContent=status.aiConfigured?`AI is connected • Model: ${status.model}`:"Add your OpenAI API key in .env to enable personalized AI analysis.";
  } catch(e) { toast(e.message,true); }
}
function renderAll() {
  const list=monthExpenses(), total=totals(list), income=Number(settings.monthlyIncome||0), balance=income-total;
  $("incomeValue").textContent=money(income); $("expenseValue").textContent=money(total);
  $("balanceValue").textContent=money(balance); $("balanceValue").style.color=balance<0?"#e05d6f":"";
  $("countValue").textContent=list.length; $("incomeFoot").textContent=income?"Monthly income saved":"Set your monthly income";
  $("expenseFoot").textContent=monthLabel(); $("balanceFoot").textContent=balance<0?"Expenses exceed your income":"Income minus expenses";
  $("chartTotal").textContent=money(total); renderCharts(list); renderTransactions(); renderBudgets(list);
}
function renderCharts(list) {
  const sums=categoryTotals(list), labels=Object.keys(sums), values=Object.values(sums);
  if(categoryChart) categoryChart.destroy();
  categoryChart=new Chart($("categoryChart"),{type:"doughnut",data:{labels, datasets:[{data:values,backgroundColor:labels.map(x=>colors[categories.indexOf(x)]||"#9aa8bc"),borderWidth:0,hoverOffset:5}]},options:{responsive:true,maintainAspectRatio:false,cutout:"76%",plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>`${c.label}: ${money(c.raw)}`}}}}});
  $("chartLegend").innerHTML=labels.length?labels.map((x,i)=>`<div class="legend-item"><i class="legend-dot" style="background:${colors[categories.indexOf(x)]||"#9aa8bc"}"></i><span>${safe(x)}</span><b>${money(sums[x])}</b></div>`).join(""):`<div class="muted">Add expenses to see your spending breakdown.</div>`;
  const month=$("monthFilter").value, [year,mon]=month.split("-").map(Number), days=new Date(year,mon,0).getDate(), dayTotals=Array(days).fill(0);
  list.forEach(x=>{const d=Number(x.date.slice(8,10));if(d>=1&&d<=days)dayTotals[d-1]+=Number(x.amount)});
  if(trendChart) trendChart.destroy();
  trendChart=new Chart($("trendChart"),{type:"line",data:{labels:dayTotals.map((_,i)=>String(i+1)),datasets:[{data:dayTotals,borderColor:"#5272ee",backgroundColor:"rgba(82,114,238,.10)",fill:true,tension:.35,pointRadius:dayTotals.length>20?0:2,pointHoverRadius:4,borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>money(c.raw)}}},scales:{x:{grid:{display:false},ticks:{color:"#9aa4b3",maxTicksLimit:10,font:{size:9}}},y:{beginAtZero:true,grid:{color:"#f0f2f6"},ticks:{color:"#9aa4b3",font:{size:9},callback:v=>v>=1000?(v/1000)+"k":v}}}}});
}
function renderTransactions() {
  const q=$("searchInput").value.toLowerCase(), cat=$("categoryFilter").value;
  const list=monthExpenses().filter(x=>(x.description.toLowerCase().includes(q)||x.category.toLowerCase().includes(q))&&(cat==="All"||x.category===cat));
  $("transactionRows").innerHTML=list.map(x=>`<tr><td>${safe(x.description)}</td><td><span class="category-chip"><i style="background:${colors[categories.indexOf(x.category)]||"#9aa8bc"}"></i>${safe(x.category)}</span></td><td>${new Date(x.date+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"})}</td><td class="amount-cell">${money(x.amount)}</td><td><div class="row-actions"><button class="icon-btn" data-edit="${x.id}" aria-label="Edit">✎</button><button class="icon-btn" data-delete="${x.id}" aria-label="Delete">×</button></div></td></tr>`).join("");
  $("emptyTransactions").classList.toggle("show",list.length===0);
  $("transactionRows").parentElement.style.display=list.length?"table":"none";
  $("transactionCount").textContent=`${list.length} transaction${list.length===1?"":"s"} shown`;
}
function renderBudgets(list) {
  const sums=categoryTotals(list);
  $("budgetList").innerHTML=categories.map((cat,i)=>{const spent=sums[cat]||0, limit=Number(budgets[cat]||0), pct=limit?Math.min(100,spent/limit*100):0, over=limit&&spent>limit;return `<div class="budget-row"><div class="budget-meta"><b>${safe(cat)}</b><span>${money(spent)} / ${money(limit)}</span></div><div class="progress"><span class="${over?"over":""}" style="width:${pct}%"></span></div><div class="budget-note">${!limit?"No budget limit set":over?`${money(spent-limit)} over budget`:`${money(Math.max(0,limit-spent))} remaining`}</div></div>`}).join("");
}
function openModal(id){$(id).hidden=false;}
function closeModal(id){$(id).hidden=true;}
function resetExpenseForm(){editId=null;$("expenseForm").reset();$("expenseDate").value=localISO(today);$("expenseModalTitle").textContent="Add an expense";$("saveExpenseBtn").textContent="Save expense";$("expenseError").textContent="";}
function openExpense(id=null){resetExpenseForm();if(id){const x=expenses.find(e=>e.id===id);if(!x)return;editId=id;$("description").value=x.description;$("amount").value=x.amount;$("category").value=x.category;$("expenseDate").value=x.date;$("expenseModalTitle").textContent="Edit expense";$("saveExpenseBtn").textContent="Update expense";}openModal("expenseModal");}
async function saveExpense(e){e.preventDefault();const body={description:$("description").value,amount:$("amount").value,category:$("category").value,date:$("expenseDate").value};try{if(editId)await api("/api/expenses/"+editId,{method:"PUT",body:JSON.stringify(body)});else await api("/api/expenses",{method:"POST",body:JSON.stringify(body)});closeModal("expenseModal");await loadAll();toast(editId?"Expense updated":"Expense added");}catch(err){$("expenseError").textContent=err.message;}}
async function deleteExpense(id){if(!confirm("Delete this expense? This cannot be undone."))return;try{await api("/api/expenses/"+id,{method:"DELETE"});await loadAll();toast("Expense deleted");}catch(e){toast(e.message,true);}}
function exportCSV(){const rows=[["Description","Amount (INR)","Category","Date"],...monthExpenses().map(x=>[x.description,x.amount,x.category,x.date])];const csv=rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n");const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`finsight-expenses-${$("monthFilter").value}.csv`;a.click();URL.revokeObjectURL(url);toast("CSV exported");}
function markdownToHtml(text){return safe(text).replace(/^### (.*)$/gm,"<h3>$1</h3>").replace(/^## (.*)$/gm,"<h2>$1</h2>").replace(/^# (.*)$/gm,"<h1>$1</h1>").replace(/^\- (.*)$/gm,"<li>$1</li>").replace(/\*\*(.*?)\*\*/g,"<strong>$1</strong>").replace(/\n\n/g,"</p><p>").replace(/\n/g,"<br>").replace(/(<li>.*?<\/li>)/gs,"<ul>$1</ul>");}
async function analyze(){const list=monthExpenses();if(!list.length){toast("Add some expenses for this month first.",true);return;}const btn=$("analyzeBtn");btn.disabled=true;btn.textContent="Analyzing...";try{const data=await api("/api/analyze",{method:"POST",body:JSON.stringify({month:$("monthFilter").value,expenses:list})});$("analysisText").innerHTML="<p>"+markdownToHtml(data.analysis)+"</p>";$("analysisPanel").hidden=false;$("analysisPanel").scrollIntoView({behavior:"smooth",block:"start"});toast("Your AI analysis is ready");}catch(e){toast(e.message,true);}finally{btn.disabled=false;btn.textContent="✦ Analyze my spending";}}
function openBudgetModal(){$("budgetInputs").innerHTML=categories.map(cat=>`<label>${cat}<input type="number" min="0" step="0.01" name="${cat}" value="${Number(budgets[cat]||0)}" required></label>`).join("");openModal("budgetModal");}

$("monthFilter").value=currentMonth;$("todayLabel").textContent=today.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"});$("greeting").textContent=`Good ${today.getHours()<12?"morning":today.getHours()<17?"afternoon":"evening"}`;
loadAll();
$("addTopBtn").onclick=()=>openExpense();$("emptyAddBtn").onclick=()=>openExpense();$("expenseForm").onsubmit=saveExpense;
$("editIncomeBtn").onclick=()=>{$("monthlyIncome").value=settings.monthlyIncome||"";openModal("incomeModal")};
$("incomeForm").onsubmit=async e=>{e.preventDefault();try{settings=await api("/api/settings",{method:"PUT",body:JSON.stringify({monthlyIncome:$("monthlyIncome").value})});closeModal("incomeModal");renderAll();toast("Monthly income saved");}catch(err){toast(err.message,true)}};
$("editBudgetsBtn").onclick=openBudgetModal;
$("budgetForm").onsubmit=async e=>{e.preventDefault();const body={};categories.forEach(c=>body[c]=$("budgetInputs").querySelector(`[name="${c}"]`).value);try{budgets=await api("/api/budgets",{method:"PUT",body:JSON.stringify(body)});closeModal("budgetModal");renderAll();toast("Budgets updated");}catch(err){toast(err.message,true)}};
$("analyzeBtn").onclick=analyze;$("exportBtn").onclick=exportCSV;
$("monthFilter").onchange=()=>{renderAll();$("analysisPanel").hidden=true};
$("searchInput").oninput=renderTransactions;$("categoryFilter").onchange=renderTransactions;
$("transactionRows").onclick=e=>{const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]");if(edit)openExpense(edit.dataset.edit);if(del)deleteExpense(del.dataset.delete)};
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>closeModal(b.dataset.close));
document.querySelectorAll(".modal-backdrop").forEach(back=>back.addEventListener("click",e=>{if(e.target===back)closeModal(back.id)}));
$("menuBtn").onclick=()=>$("sidebar").classList.toggle("open");
document.querySelectorAll(".nav-link").forEach(a=>a.addEventListener("click",()=>{$("sidebar").classList.remove("open");document.querySelectorAll(".nav-link").forEach(x=>x.classList.remove("active"));a.classList.add("active")}));
document.addEventListener("keydown",e=>{if(e.key==="Escape")document.querySelectorAll(".modal-backdrop").forEach(m=>closeModal(m.id))});
