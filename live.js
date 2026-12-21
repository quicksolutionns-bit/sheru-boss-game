/* Sheru Bhai live: Firebase auth + cloud save + refer + leaderboard + wallet */
(function(){
"use strict";
var SET={startBalance:100000,priceMult:1,incomeMult:1,expenseMult:1,referBonus:1000000,commissionRate:10,commissionCap:25000,withdrawMin:100,weeklyCap:1000,announcement:"",prizes:"500,300,200,100,100,100,100,100,100,100"};
var user=null,doc=null,db=null,auth=null,saveT=null,dayEarned=0,ready=false;
var DEVICE_ID=localStorage.getItem("sheru_device");if(!DEVICE_ID){DEVICE_ID="dev-"+Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem("sheru_device",DEVICE_ID);}
function el(html){var d=document.createElement("div");d.innerHTML=html;return d.firstElementChild;}
function score(){return Math.round((S.balance||0)+(S.spent||0));}
function codeGen(){return "SHERU"+Math.random().toString(36).slice(2,8).toUpperCase();}
/* bottom nav + bar + announce */
var bar=el('<div id="sheruBar"><span id="sheruWho">🦁 Sheru Bhai</span><button id="sheruLogout">Logout</button></div>');
document.body.prepend(bar);
var wrap=document.querySelector(".wrap");
if(wrap){var an=el('<div id="announce"></div>');wrap.prepend(an);}
var nav=el('<nav id="bottomNav">'+[["home","🏠","Home"],["empire","💰","Income"],["bazar","🛒","Bazar"],["refer","👫","Refer"],["profile","👤","Profile"]].map(function(x){return '<button data-go="'+x[0]+'">'+x[1]+'<br>'+x[2]+'</button>';}).join("")+'</nav>');
document.body.appendChild(nav);
function gotoTab(t){var b=document.querySelector('.tab-btn[data-tab="'+t+'"]');if(b)b.click();window.scrollTo({top:0,behavior:"smooth"});
 nav.querySelectorAll("button").forEach(function(x){x.classList.toggle("on",x.dataset.go===t);});}
nav.addEventListener("click",function(e){var b=e.target.closest("button");if(b)gotoTab(b.dataset.go);});
/* auth overlay */
var ov=el('<div id="sheruAuth"><div class="box"><div style="font-size:3rem;text-align:center">🦁</div><h2 style="text-align:center">Sheru Bhai</h2><p style="text-align:center">1 lakh theke empire banao<br>Game 1 crore = real ৳1</p><div class="err" id="authErr"></div><input id="aName" placeholder="Tomar nam"><input id="aPhone" placeholder="Phone (01xxxxxxxxx)"><input id="aEmail" type="email" placeholder="Email"><input id="aPass" type="password" placeholder="Password (kompokkhe 6)"><input id="aRef" placeholder="Refer code (thakle)"><button id="aSignup">Account Khulo</button><button id="aLogin" class="ghost">Login Koro</button><p style="font-size:.85rem;text-align:center">Account korlei game save hobe, leaderboard e nam uthbe.</p></div></div>');
document.body.appendChild(ov);
var refParam=new URLSearchParams(location.search).get("ref");if(refParam)ov.querySelector("#aRef").value=refParam;
function err(m){ov.querySelector("#authErr").textContent=m||"";}
firebase.initializeApp(window.FIREBASE_CONFIG);auth=firebase.auth();db=firebase.firestore();
db.collection("sheru_settings").doc("config").get().then(function(s){if(s.exists){Object.assign(SET,s.data());showAnn();}}).catch(function(){});
function showAnn(){var a=document.getElementById("announce");if(a&&SET.announcement){a.style.display="block";a.textContent="📢 "+SET.announcement;}}
/* settings multipliers */
var _earn=window.earn,_spend=window.spend;
window.earn=function(a){dayEarned+=a*SET.incomeMult;_earn(Math.round(a*SET.incomeMult));};
window.spend=function(a){_spend(Math.round(a*SET.priceMult));};
var _next=window.nextDay;
window.nextDay=function(m){var earned=dayEarned;dayEarned=0;_next(m);payCommission(earned);queueSave();};
function payCommission(earned){
 if(!user||!doc||!doc.chain||earned<=0)return;
 var amt=Math.min(SET.commissionCap,Math.round(earned*SET.commissionRate/100));if(amt<=0)return;
 doc.chain.slice(0,3).forEach(function(uid,i){if(!uid||uid===user.uid)return;
  db.collection("sheru_commissions").add({toUid:uid,fromUid:user.uid,fromName:doc.name||"",gen:i+1,amount:amt,type:"commission",claimed:false,createdAt:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});});
}
async function claimPending(){
 var q=await db.collection("sheru_commissions").where("toUid","==",user.uid).where("claimed","==",false).get();
 var total=0,batch=db.batch();
 q.forEach(function(d){total+=d.data().amount||0;batch.update(d.ref,{claimed:true});});
 if(total>0){await batch.commit();S.balance+=total;S.referPending=0;toast("👫 Refer theke <span class='gold'>"+fmt(total)+"</span> ashlo!");renderAll();}
 return total;
}
async function loadUser(u,signup){
 user=u;
 var ref=db.collection("sheru_users").doc(u.uid),snap=await ref.get();
 if(!snap.exists){
   var name=ov.querySelector("#aName").value.trim()||u.email.split("@")[0];
   var phone=ov.querySelector("#aPhone").value.trim();
   var refCode=(ov.querySelector("#aRef").value.trim()||"").toUpperCase(),chain=[],referredBy="";
   if(refCode){try{var rc=await db.collection("sheru_refer_codes").doc(refCode).get();
     if(rc.exists&&rc.data().uid!==u.uid){var rd=await db.collection("sheru_users").doc(rc.data().uid).get();
       var rdata=rd.exists?rd.data():{};
       if(rdata.deviceId&&rdata.deviceId===DEVICE_ID){/* same device: no bonus/chain (anti-fraud) */}
       else if(rdata.email&&rdata.email.toLowerCase()===u.email.toLowerCase()){/* same email */}
       else{referredBy=rc.data().uid;chain=[referredBy].concat(rdata.chain||[]).slice(0,3);}}}catch(e){}}
   S=freshState();S.balance=SET.startBalance;S.referCode=codeGen();
   S.profile={name:name,phone:phone,email:u.email};
   doc={name:name,email:u.email,phone:phone,deviceId:DEVICE_ID,referCode:S.referCode,referredBy:referredBy,chain:chain,banned:false,balance:S.balance,level:1,xp:0,score:score(),state:JSON.stringify(S),createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
   await ref.set(doc);
   await db.collection("sheru_refer_codes").doc(S.referCode).set({uid:u.uid,name:name});
   if(referredBy)await db.collection("sheru_commissions").add({toUid:referredBy,fromUid:u.uid,fromName:name,gen:1,amount:SET.referBonus,type:"bonus",claimed:false,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
 }else{
   doc=snap.data();
   if(doc.banned){err("⛔ Account bondho kora hoise. Admin er sathe jogajog koro.");await auth.signOut();return;}
   try{var st=JSON.parse(doc.state||"{}");var base=freshState();S=Object.assign(base,st);}catch(e){S=freshState();}
   if(doc.adminBalance!==undefined&&doc.adminBalance!==null){S.balance=doc.adminBalance;await ref.update({adminBalance:null});}
 }
 ready=true;ov.style.display="none";
 document.getElementById("sheruWho").textContent="🦁 "+(doc.name||u.email)+" · "+(doc.referCode||S.referCode||"");
 S.referCode=doc.referCode||S.referCode;
 renderAll();gotoTab("home");loadLeaderboard();claimPending().catch(function(){});queueSave();
}
function queueSave(){if(!ready||!user)return;clearTimeout(saveT);saveT=setTimeout(saveNow,1200);}
async function saveNow(){if(!ready||!user)return;
 try{await db.collection("sheru_users").doc(user.uid).set({name:(S.profile&&S.profile.name)||doc.name,email:user.email,phone:(S.profile&&S.profile.phone)||doc.phone||"",referCode:S.referCode,deviceId:doc.deviceId||DEVICE_ID,referredBy:doc.referredBy||"",chain:doc.chain||[],banned:!!doc.banned,balance:Math.round(S.balance),level:levelInfo(S.xp).level,xp:S.xp,score:score(),state:JSON.stringify(S),updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});}catch(e){}}
setInterval(saveNow,15000);document.addEventListener("visibilitychange",function(){if(document.hidden)saveNow();});
var _render=window.renderAll;window.renderAll=function(p){_render(p);queueSave();injectLive();};
async function loadLeaderboard(){
 var host=document.getElementById("panel-rank");if(!host)return;
 var box=document.getElementById("liveRank");
 if(!box){box=el('<div class="livebox" id="liveRank"><h3>🏆 Live Leaderboard — Top 10</h3><div id="liveRankBody">Load hocche...</div></div>');host.prepend(box);}
 try{var q=await db.collection("sheru_users").orderBy("score","desc").limit(10).get();
  var prizes=String(SET.prizes).split(",");
  var rows="",i=0;q.forEach(function(d){var x=d.data();i++;
   rows+="<tr"+(user&&d.id===user.uid?' style="background:#fff3cd;font-weight:800"':"")+"><td>"+i+"</td><td>"+esc(x.name||"Player")+"</td><td>Lv "+(x.level||1)+"</td><td>"+fmt(x.score||0)+"</td><td>৳"+(prizes[i-1]||0)+"</td></tr>";});
  document.getElementById("liveRankBody").innerHTML="<table><tr><th>#</th><th>Nam</th><th>Level</th><th>Sompod</th><th>Prize</th></tr>"+(rows||'<tr><td colspan="5">Ekhono keu nai</td></tr>')+"</table><button class='big-btn green' id='btnRankRefresh'>🔄 Refresh</button>";
  document.getElementById("btnRankRefresh").onclick=loadLeaderboard;
 }catch(e){document.getElementById("liveRankBody").textContent="Leaderboard load hoy nai: "+e.message;}
}
function injectLive(){
 /* real refer link + claim */
 document.querySelectorAll("p").forEach(function(p){if(p.textContent.indexOf("sherubhai.game/join")>-1&&S.referCode)p.innerHTML=p.innerHTML.replace(/sherubhai\.game\/join\?ref=[A-Z0-9]*/g,location.origin+location.pathname+"?ref="+S.referCode);});
 var rp=document.getElementById("panel-refer");
 if(rp&&!document.getElementById("liveRefer")){
   var b=el('<div class="livebox" id="liveRefer"><h3>👫 Real Refer Income</h3><p>Link: <b>'+location.origin+location.pathname+'?ref='+(S.referCode||"")+'</b></p><p>Refer korlei <b>'+fmt(SET.referBonus)+'</b> bonus + 3 generation <b>'+SET.commissionRate+'%</b> commission.</p><button class="big-btn green" id="btnClaimComm">💰 Commission Collect</button><div id="commLog"></div></div>');
   rp.prepend(b);
   b.querySelector("#btnClaimComm").onclick=function(){claimPending().then(function(t){if(!t)toast("Joma commission nai");loadCommLog();});};
   loadCommLog();
 }
}
async function loadCommLog(){var h=document.getElementById("commLog");if(!h||!user)return;
 try{var q=await db.collection("sheru_commissions").where("toUid","==",user.uid).limit(30).get();
  var rows="";q.forEach(function(d){var x=d.data();rows+="<tr><td>"+esc(x.fromName||"")+"</td><td>Gen "+x.gen+"</td><td>"+x.type+"</td><td>"+fmt(x.amount)+"</td><td>"+(x.claimed?"✅":"⏳")+"</td></tr>";});
  h.innerHTML="<table><tr><th>Kar theke</th><th>Gen</th><th>Type</th><th>Taka</th><th></th></tr>"+rows+"</table>";}catch(e){}}
/* withdraw intercept */
document.addEventListener("click",async function(e){
 if(e.target&&e.target.id==="btnWithdraw"){
   e.preventDefault();e.stopImmediatePropagation();
   var real=Math.floor(S.balance/10000000);
   if(real<SET.withdrawMin){toast("😢 Minimum withdraw ৳"+SET.withdrawMin+" (= "+SET.withdrawMin+" crore game taka)");return;}
   var bk=(document.getElementById("wdBkash")||{}).value||prompt("bKash number daw:");
   if(!bk||bk.replace(/\D/g,"").length<11){toast("Sothik bKash number daw");return;}
   var amt=SET.withdrawMin;
   S.balance-=amt*10000000;S.walletWithdrawn=(S.walletWithdrawn||0)+amt;
   await db.collection("sheru_withdraws").add({uid:user.uid,name:doc.name,email:user.email,amountReal:amt,bkash:bk,status:"pending",createdAt:firebase.firestore.FieldValue.serverTimestamp()});
   toast("✅ Withdraw request geche: ৳"+amt+" — admin check kore pathabe");renderAll();saveNow();
 }
},true);
ov.querySelector("#aSignup").onclick=async function(){err("");
 var email=ov.querySelector("#aEmail").value.trim(),pass=ov.querySelector("#aPass").value;
 if(ov.querySelector("#aName").value.trim().length<3)return err("Nam daw");
 try{var c=await auth.createUserWithEmailAndPassword(email,pass);await loadUser(c.user,true);}catch(e){err(e.message);}};
ov.querySelector("#aLogin").onclick=async function(){err("");
 try{var c=await auth.signInWithEmailAndPassword(ov.querySelector("#aEmail").value.trim(),ov.querySelector("#aPass").value);await loadUser(c.user,false);}catch(e){err(e.message);}};
document.getElementById("sheruLogout").onclick=async function(){await saveNow();await auth.signOut();location.reload();};
auth.onAuthStateChanged(function(u){if(u&&!ready)loadUser(u,false).catch(function(e){err(e.message);});});
window.__addDayEarned=function(a){dayEarned+=a;};
window.SHERU_LIVE={save:saveNow,leaderboard:loadLeaderboard,claim:claimPending,settings:function(){return SET;},user:function(){return user;},doc:function(){return doc;},db:function(){return db;}};
})();

/* === GLOBAL: language/currency, menu drawer, auto-collect, guide === */
(function(){
"use strict";
var lang=localStorage.getItem("sheru_lang")||"en";
var cur=localStorage.getItem("sheru_cur")||"usd";
var RATE=120; /* display only: $1 = ৳120 game taka */
function t(en,bn){return lang==="en"?en:bn;}
/* currency display */
var _fmt=window.fmt,_fmtShort=window.fmtShort;
function usd(n){var v=n/RATE,neg=v<0;v=Math.abs(v);
 var s=v>=1000?Math.round(v).toLocaleString("en-US"):v>=10?(Math.round(v*10)/10):(Math.round(v*100)/100);
 return (neg?"-$":"$")+s;}
window.fmt=function(n){return cur==="usd"?usd(n):_fmt(n);};
window.fmtShort=function(n){if(cur!=="usd")return _fmtShort(n);var v=n/RATE;
 if(Math.abs(v)>=1000000)return "$"+(Math.round(v/100000)/10)+"M";
 if(Math.abs(v)>=1000)return "$"+(Math.round(v/100)/10)+"k";return usd(n);};
window.croreText=function(n){return cur==="usd"?usd(n):(n>=10000000?(Math.round(n/10000000*100)/100)+" crore taka":_fmtShort(n).replace("৳","")+" taka");};
/* translation dictionary (Bangla Roman -> simple English) */
var DICT=[
["Taka Nai? Ekhane Theke Suru","No Money? Start Here"],["Income Kothay?","Where is the Income?"],
["Daily Kaj — Taka Na Thakleo Income (instant)","Daily Work — Earn Even With No Money (instant)"],
["Cha Dokane Kaj","Work at Tea Stall"],["Delivery Help","Delivery Help"],["Bazar Bohon","Carry Groceries"],
["Dokan Sajano","Arrange a Shop"],["Online Task","Online Task"],["Rickshaw Chalao","Drive Rickshaw"],
["Olpo Takar Business","Small-Money Business"],["Prothom 7 Diner Guide Mission","First 7 Days Guide Mission"],
["Kothay Ki Ase?","Where is Everything?"],["Next Goal","Next Goal"],["Ajker income (anumanik)","Today's income (est.)"],
["Ajker khoroch (anumanik)","Today's expense (est.)"],["JOMA PROFIT","SAVED PROFIT"],
["Bazar kino, bet khelo, building banao, business kholo, nijer sohor sajao — dekho Sheru Bhai hoye koto taka khoroch ar income korte paro!","Buy things, play bets, build buildings, open businesses, build your own city — become Sheru Bhai and grow your empire!"],
["1 lakh theke empire banao","Build an empire from 100,000"],["Game 1 crore = real ৳1","10,000,000 game money = real ৳1"],
["Account Khulo","Create Account"],["Login Koro","Log In"],["Tomar nam","Your name"],["Phone (01xxxxxxxxx)","Phone number"],
["Password (kompokkhe 6)","Password (at least 6)"],["Refer code (thakle)","Refer code (if you have one)"],
["Account korlei game save hobe, leaderboard e nam uthbe.","Your game saves and your name goes on the leaderboard."],
["Porer Din","Next Day"],["Sound: Off","Sound: Off"],["Save Code","Save Code"],["Reset","Reset"],["Summary","Summary"],["Receipt","Receipt"],
["Sohor / Sorkar","City / Government"],["Garage / Tour","Garage / Tour"],["Boss Power","Boss Power"],["Mission","Mission"],
["Taka / Bank","Money / Bank"],["Rank / ID","Rank / ID"],["Empire / Map","Empire / Map"],["Sheru Sajao","Dress Sheru"],
["Reel / Season","Reel / Season"],["Profile","Profile"],["Wallet / Prize","Wallet / Prize"],["Family Needs","Family Needs"],
["Refer Income","Refer Income"],["Khoroch / Loan / Refer","Expenses / Loan / Refer"],["Home","Home"],["Bazar","Shop"],["Bet","Bet"],
["Building","Building"],["Business","Business"],["Suru","Start"],["Khela","Play"],["Income","Income"],["Jibon","Life"],["Sohor","City"],["Rank","Rank"],
["Collect Koro","Collect"],["Collect koro","Collect"],["collect koro","collect"],["Joma commission","Saved commission"],
["Joma tax","Saved tax"],["Joma profit","Saved profit"],["Joma:","Saved:"],["Mot khoroch","Total spent"],["taka baki","money left"],
["Ekhono kichu khoroch koro nai, Boss!","You have not spent anything yet, Boss!"],["sesh","spent"],
["Cha Dokandar","Tea Seller"],["Dokan Malik","Shop Owner"],["Choto Businessman","Small Businessman"],
["Boro Businessman","Big Businessman"],["Area Boss","Area Boss"],["Sohor Malik","City Owner"],["Sheru Boss","Sheru Boss"],["Sheru Samrat","Sheru Emperor"],
["Level","Level"],["Din","Day"],["Taka","Money"],["Khoroch","Expense"],
["income","income"],["profit","profit"],["Bhar","Rent"],["Dokan","Shop"],["Kaj","Work"],
["poribar","family"],["Poribar","Family"],["Khabar","Food"],["Bondhu","Friend"],
["Ekhn","Now"],["Age","First"],["tarpor","then"],["Koro","Do it"],
["Kino","Buy"],["Kholo","Open"],["Banao","Build"],["Dekho","See"],
["paba","you will get"],["hobe","will be"],["ache","there is"],["nai","none"],["Nai","None"],["lagbe","needed"],
["protidin","every day"],["Protidin","Every day"],["Mash","Month"],["bochor","year"],
["Cha","Tea"],["Bari","House"],["Jomi","Land"],["Gari","Car"],
["manush","people"],["Manush","People"],["upohar","gift"],["Upohar","Gift"],["khushi","happiness"],["Khushi","Happiness"],
["sompod","wealth"],["Sompod","Wealth"],["Mot","Total"],["Sob","All"],
["notun","new"],["Notun","New"],["boro","big"],["Boro","Big"],["choto","small"],["Choto","Small"],["olpo","little"],
["sohoj","easy"],["kothin","hard"],["valo","good"],["bhalo","good"],["sundor","beautiful"],
["Bujhlam, Boss!","Got it, Boss!"],["khele","play"],["Khelo","Play"],["khelte","to play"],
["৳10,00,000","$8,333"],["৳10 lakh","$8,333"],["10 lakh game taka","1,000,000 game money"],["10 Lakh","1,000,000"]
];
DICT.push(["Bari/Dokan Bhara","House/Shop Rent"],["Current Bill (Biddut)","Electricity Bill"],["Pani / Gas / Internet","Water / Gas / Internet"],["Kacha Mal / Stock","Raw Materials / Stock"],["Transport / Tel","Transport / Fuel"],["Maintenance / Meramot","Maintenance"],["Tax / License / Trade Fee","Tax / License"],["Staff Salary","Staff Salary"],["Monthly Khoroch","Monthly Expenses"],["Daily Khabar","Daily Food"],["Poribarer Chahida","Family Needs"],["Amar Team Tree","My Team Tree"],["Kar theke koto taka ashlo","Who sent how much"]);
DICT.sort(function(a,b){return b[0].length-a[0].length;});
var orig=new WeakMap(),applying=false;
function tr(s){if(lang!=="en")return s;var out=s;
 for(var i=0;i<DICT.length;i++){if(out.indexOf(DICT[i][0])>-1)out=out.split(DICT[i][0]).join(DICT[i][1]);}
 return out;}
function applyLang(){
 if(applying)return;applying=true;
 try{
  var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
   var p=n.parentElement;if(!p)return NodeFilter.FILTER_REJECT;
   if(p.closest("script,style,#tutorial,#menuDrawer,#guideCard,#sheruBar,#bottomNav"))return NodeFilter.FILTER_REJECT;
   return n.nodeValue.trim()?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;}});
  var nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(function(n){if(!orig.has(n))orig.set(n,n.nodeValue);
   var base=orig.get(n),want=tr(base);if(n.nodeValue!==want)n.nodeValue=want;});
  document.querySelectorAll("input[placeholder]").forEach(function(inp){
   if(!inp.dataset.origPh)inp.dataset.origPh=inp.placeholder;
   inp.placeholder=tr(inp.dataset.origPh);});
 }finally{applying=false;}
}
/* top bar buttons */
var bar=document.getElementById("sheruBar");
var btns=document.createElement("span");btns.className="barBtns";
btns.innerHTML='<button id="btnMenu">☰ Menu</button><button id="btnLang">'+(lang==="en"?"🌐 EN":"🌐 BN")+'</button><button id="btnCur">'+(cur==="usd"?"$ USD":"৳ BDT")+'</button><button id="btnHelp">❓ Help</button>';
var logout=document.getElementById("sheruLogout");if(logout)logout.remove();
bar.appendChild(btns);
var lo=document.createElement("button");lo.id="sheruLogout2";lo.textContent="Logout";btns.appendChild(lo);
lo.onclick=function(){var b=document.getElementById("sheruLogout");};
/* keep original logout handler: rebind via stored element click */
lo.onclick=function(){if(logout)logout.click();};
/* drawer */
var TABLBL={home:["🏠 Home","Start here"],bazar:["🛒 Shop","Buy things & food"],bet:["🎲 Bet","Coin flip & spin"],
building:["🏢 Building","Rent income"],business:["💼 Business","Open a shop"],sohor:["🏙️ City","Roads, school, tax"],
garage:["🚗 Garage","Cars & tours"],boss:["👑 Boss Power","Guards & fights"],mission:["🎯 Mission","Daily rewards"],
taka:["📈 Money/Bank","Shares & bank"],rank:["🏆 Rank","Top 10 prize"],empire:["🏭 Empire","Grow big"],
sajao:["🎨 Dress Sheru","Suit & glasses"],reel:["🎬 Reel","Share cards"],profile:["👤 Profile","Your account"],
wallet:["👛 Wallet","Withdraw prize"],khoroch:["🧾 Expenses","Bills, loan, refer"],family:["👨‍👩‍👧 Family","Family needs"],
refer:["👫 Refer","Earn from friends"]};
var drawer=document.createElement("div");drawer.id="menuDrawer";
drawer.innerHTML='<div class="sheet"><h3 id="drawerTitle"></h3><div class="menuGrid" id="menuGrid"></div></div>';
document.body.appendChild(drawer);
function gotoTab2(id){var b=document.querySelector('.tab-btn[data-tab="'+id+'"]');if(b)b.click();
 drawer.classList.remove("open");window.scrollTo({top:0,behavior:"smooth"});markBottom(id);}
function openDrawer(){
 document.getElementById("drawerTitle").textContent=t("☰ All Sections — tap one","☰ Sob Section — ekta te tap koro");
 var grid=document.getElementById("menuGrid");grid.innerHTML="";
 var seen={};
 document.querySelectorAll(".tab-btn[data-tab]").forEach(function(b){
  var id=b.getAttribute("data-tab");if(seen[id])return;seen[id]=1;
  var lbl=TABLBL[id]||[b.textContent.trim(),""];
  var btn=document.createElement("button");if(b.classList.contains("active"))btn.className="on";
  btn.innerHTML=(lang==="en"?lbl[0]:b.textContent.trim())+"<small>"+(lang==="en"?lbl[1]:"")+"</small>";
  btn.onclick=function(){gotoTab2(id);};grid.appendChild(btn);});
 drawer.classList.add("open");
}
drawer.addEventListener("click",function(e){if(e.target===drawer)drawer.classList.remove("open");});
document.getElementById("btnMenu").onclick=openDrawer;
/* bottom nav: Home Income Work Shop Profile */
var nav=document.getElementById("bottomNav");
var BNAV=[["home","🏠","Home","Home"],["empire","💰","Income","Income"],["home","💪","Work","Kaj"],["bazar","🛒","Shop","Bazar"],["profile","👤","Profile","Profile"]];
function renderBottom(){nav.innerHTML=BNAV.map(function(x,i){
 return '<button data-go="'+x[0]+'" data-i="'+i+'">'+x[1]+'<br>'+(lang==="en"?x[2]:x[3])+'</button>';}).join("");}
function markBottom(id){nav.querySelectorAll("button").forEach(function(b){b.classList.toggle("on",b.dataset.go===id);});}
renderBottom();markBottom("home");
nav.onclick=function(e){var b=e.target.closest("button");if(!b)return;gotoTab2(b.dataset.go);
 if(b.dataset.i==="2"){setTimeout(function(){var c=document.getElementById("sohojCard");if(c)c.scrollIntoView({behavior:"smooth"});},80);}};
/* guide card + expense card on home */
function injectGuide(){
 var home=document.getElementById("panel-home");if(!home)return;
 if(!document.getElementById("guideCard")){
  var g=document.createElement("div");g.id="guideCard";
  home.insertBefore(g,home.firstChild);
 }
 var g=document.getElementById("guideCard");
 var html='<h3>'+t("🧭 How to Play — Follow the Steps","🧭 Kivabe Khelba — Step Follow Koro")+'</h3><div class="guideSteps">'+
  '<button data-g="work"><b>Step 1 💪 '+t("Work","Kaj")+'</b> → '+t("Tap Work below, do daily jobs, earn money","Niche Work e tap kore daily kaj kore taka kamao")+'</button>'+
  '<button data-g="shop"><b>Step 2 🛒 '+t("Shop","Dokan")+'</b> → '+t("Buy food and small business (tea stall)","Khabar ar choto business (cha stall) kino")+'</button>'+
  '<button data-g="income"><b>Step 3 💰 '+t("Income","Income")+'</b> → '+t("Profit comes to your balance automatically every day","Profit protidin nije nije balance e dhukbe")+'</button>'+
  '<button data-g="menu"><b>Step 4 ☰ Menu</b> → '+t("Tap Menu (top) to open all sections","Sob section khulte upore Menu tap koro")+'</button></div>';
 if(g.innerHTML!==html){g.innerHTML=html;
  g.querySelectorAll("button").forEach(function(b){b.onclick=function(){
   var k=b.dataset.g;if(k==="menu")openDrawer();else if(k==="work"){gotoTab2("home");
    setTimeout(function(){var c=document.getElementById("sohojCard");if(c)c.scrollIntoView({behavior:"smooth"});},80);}
   else if(k==="shop")gotoTab2("bazar");else gotoTab2("empire");};});}
 /* expense breakdown card */
 if(typeof window.monthlyExpenses==="function"&&typeof S!=="undefined"){
  var exp;try{exp=window.monthlyExpenses();}catch(e){exp=null;}
  if(exp){
   var ec=document.getElementById("expenseCard");
   if(!ec){ec=document.createElement("div");ec.id="expenseCard";ec.className="livebox";g.after(ec);}
   var rows=exp.lines.map(function(l){return "<tr><td>"+l.icon+" "+tr(l.name)+"</td><td style='text-align:right'><b>"+fmt(l.amt)+"</b></td></tr>";}).join("");
   var eh='<h3>'+t("🧾 Monthly Expenses","🧾 Monthly Khoroch")+' · '+fmt(exp.total)+'</h3>'+
    '<p>'+t("Expenses start very low ("+Math.round((exp.scale||1)*100)+"% now) and grow slowly as days and businesses grow. Food/day: ","Khoroch suru te khub olpo (ekhn "+Math.round((exp.scale||1)*100)+"%), din/business barle aste aste barbe. Khabar/din: ")+
    (typeof window.foodCost==="function"?fmt(window.foodCost(1)):"")+'</p><table>'+rows+'</table>';
   if(ec.innerHTML!==eh)ec.innerHTML=eh;
  }
 }
}
/* hide collect buttons, show auto note */
function hideCollect(){
 document.querySelectorAll("button").forEach(function(b){
  if(b.closest("#menuDrawer,#bottomNav,#sheruBar"))return;
  var tx=b.textContent||"";
  if(/Collect|Tolo/.test(tx)&&!/auto/i.test(tx))b.style.display="none";});
 document.querySelectorAll(".panel").forEach(function(p){
  if(p.querySelector(".autoNote"))return;
  var head=p.querySelector(".panel-head");if(!head)return;
  var n=document.createElement("div");n.className="autoNote";
  n.textContent=t("✅ Profit auto-collects to your balance every day — no button needed","✅ Profit protidin nije nije balance e dhuke — button lagbe na");
  head.after(n);});
}
/* auto-collect all pending profit */
function autoCollect(silent){
 if(typeof S==="undefined"||!S)return 0;
 if(S.referTeam&&S.referTeam.length)S.referTeam=[]; /* fake/demo team removed: real Firebase refer only */
 var parts=[],total=0;
 function takeObj(obj,label){if(!obj)return;var s=0;for(var k in obj){s+=obj[k]||0;obj[k]=0;}
  if(s>0){parts.push(label+" "+fmt(s));total+=s;}}
 function takeVal(key,label){var v=S[key]||0;if(v>0){parts.push(label+" "+fmt(v));total+=v;S[key]=0;}}
 takeObj(S.pendingRent,t("🏠 Rent","🏠 Bhara"));
 takeObj(S.pendingProfit,t("💼 Business","💼 Business"));
 takeVal("pendingEmpire",t("🏭 Empire","🏭 Empire"));
 takeVal("taxPending",t("🧾 Tax","🧾 Tax"));
 takeVal("referPending",t("👫 Refer","👫 Refer"));
 takeVal("pendingSmall",t("🌱 Small business","🌱 Choto business"));
 takeVal("pendingMicro",t("🛒 Micro business","🛒 Micro business"));
 if(total>0){S.balance+=total;if(window.__addDayEarned)window.__addDayEarned(total);
  if(!silent&&typeof toast==="function")toast(t("💰 Auto-collected: ","💰 Auto-collect holo: ")+"<span class='gold'>"+fmt(total)+"</span><br><small>"+parts.join(" · ")+"</small>");
  if(typeof renderAll==="function")renderAll(false);}
 return total;
}
var _nd=window.nextDay;
window.nextDay=function(m){_nd(m);setTimeout(function(){autoCollect(false);
 if(window.SHERU_LIVE&&window.SHERU_LIVE.claim)window.SHERU_LIVE.claim().catch(function(){});},60);};
setInterval(function(){var ov=document.getElementById("sheruAuth");
 if(ov&&ov.style.display!=="none")return;autoCollect(false);},8000);
/* tutorial */
var tut=document.createElement("div");tut.id="tutorial";document.body.appendChild(tut);
function showTutorial(){
 tut.innerHTML='<div class="box"><h2>🦁 '+t("Welcome, Boss!","Sagotom, Boss!")+'</h2>'+
 '<div class="step">💪 <b>Step 1 — '+t("Work","Kaj")+'</b><br>'+t("Tap Work at the bottom. Do daily jobs and earn money.","Niche Work tap koro. Daily kaj kore taka kamao.")+'</div>'+
 '<div class="step">🛒 <b>Step 2 — '+t("Shop","Dokan")+'</b><br>'+t("Buy food and a small business, like a tea stall.","Khabar ar choto business kino, jemon cha stall.")+'</div>'+
 '<div class="step">💰 <b>Step 3 — '+t("Income","Income")+'</b><br>'+t("Profit auto-collects to your balance every day.","Profit protidin nije nije balance e dhuke.")+'</div>'+
 '<div class="step">☰ <b>Step 4 — Menu</b><br>'+t("Tap Menu at the top to see all sections.","Sob section dekhte upore Menu tap koro.")+'</div>'+
 '<div class="row"><button class="skip" id="tutSkip">'+t("Skip","Bad Dao")+'</button><button class="start" id="tutStart">'+t("▶ Start Playing","▶ Khela Suru")+'</button></div></div>';
 tut.classList.add("open");
 function close(){tut.classList.remove("open");localStorage.setItem("sheru_tutorial_done","1");}
 document.getElementById("tutSkip").onclick=close;
 document.getElementById("tutStart").onclick=function(){close();gotoTab2("home");};
}
document.getElementById("btnHelp").onclick=showTutorial;
if(!localStorage.getItem("sheru_tutorial_done"))setTimeout(showTutorial,600);
/* toggles */
document.getElementById("btnLang").onclick=function(){
 lang=lang==="en"?"bn":"en";localStorage.setItem("sheru_lang",lang);
 this.textContent=lang==="en"?"🌐 EN":"🌐 BN";renderBottom();injectGuide();applyLang();
 if(typeof renderAll==="function")renderAll(false);setTimeout(applyLang,80);};
document.getElementById("btnCur").onclick=function(){
 cur=cur==="usd"?"bdt":"usd";localStorage.setItem("sheru_cur",cur);
 this.textContent=cur==="usd"?"$ USD":"৳ BDT";
 if(typeof renderAll==="function")renderAll(false);setTimeout(function(){injectGuide();applyLang();},80);};
/* keep UI updated after renders */
var _ra=window.renderAll;
window.renderAll=function(p){_ra(p);setTimeout(function(){injectGuide();hideCollect();applyLang();},30);};
var moT=null;
new MutationObserver(function(){if(applying)return;clearTimeout(moT);
 moT=setTimeout(function(){injectGuide();hideCollect();applyLang();},250);})
 .observe(document.body,{childList:true,subtree:true});
setTimeout(function(){injectGuide();hideCollect();applyLang();autoCollect(true);},500);
window.SHERU_GLOBAL={autoCollect:autoCollect,openDrawer:openDrawer,showTutorial:showTutorial,
 lang:function(){return lang;},cur:function(){return cur;}};
})();

/* === REAL REFER TREE (Firebase users, no demo/fake team) === */
(function(){
"use strict";
function esc2(s){return String(s||"").replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
async function loadTree(){
 var host=document.getElementById("panel-refer");if(!host||!window.SHERU_LIVE)return;
 var user=window.SHERU_LIVE.user(),db=window.SHERU_LIVE.db(),doc=window.SHERU_LIVE.doc();
 if(!user||!db)return;
 var box=document.getElementById("realReferTree");
 if(!box){box=document.createElement("div");box.className="livebox";box.id="realReferTree";host.prepend(box);}
 var en=(localStorage.getItem("sheru_lang")||"en")==="en";
 try{
  var levels=[[],[],[]],frontier=[user.uid];
  for(var g=0;g<3;g++){
   var next=[];
   for(var i=0;i<frontier.length;i++){
    var q=await db.collection("sheru_users").where("referredBy","==",frontier[i]).get();
    q.forEach(function(d){var x=d.data();levels[g].push({id:d.id,name:x.name,email:x.email,level:x.level,balance:x.balance,deviceId:x.deviceId});
     next.push(d.id);});
   }
   frontier=next;if(!frontier.length)break;
  }
  var total=levels[0].length+levels[1].length+levels[2].length;
  var html="<h3>🌳 "+(en?"My Real Refer Team (3 Generations)":"Amar Real Refer Team (3 Generation)")+"</h3>"+
   "<p>"+(en?"Share your link. Friend joins = <b>1,000,000 bonus</b>. Their daily profit = <b>10% commission</b> auto-added to your balance (3 generations). Same device/email = no bonus (anti-fraud).":
   "Link share koro. Bondhu join korlei <b>10 lakh bonus</b>. Tar daily profit theke <b>10% commission</b> auto balance e dhukbe (3 generation). Ek device/email hole bonus nai (anti-fraud).")+"</p>"+
   "<p><b>"+(en?"Team total":"Team mot")+": "+total+"</b> · Gen1: "+levels[0].length+" · Gen2: "+levels[1].length+" · Gen3: "+levels[2].length+"</p>";
  levels.forEach(function(list,g){
   html+="<h4>"+(g===0?"👤 Generation 1":g===1?"👥 Generation 2":"👨‍👩‍👧 Generation 3")+" — 10%</h4>";
   html+=list.length?"<table><tr><th>"+(en?"Name":"Nam")+"</th><th>Level</th><th>"+(en?"Balance":"Balance")+"</th></tr>"+
    list.map(function(x){return "<tr><td>"+esc2(x.name)+"</td><td>Lv "+(x.level||1)+"</td><td>"+fmt(x.balance||0)+"</td></tr>";}).join("")+"</table>"
    :"<p>"+(en?"No one yet — share your refer link!":"Ekhono keu nai — refer link share koro!")+"</p>";
  });
  html+='<button class="big-btn green" id="btnTreeRefresh">🔄 '+(en?"Refresh Team":"Team Refresh")+"</button>";
  if(box.innerHTML!==html){box.innerHTML=html;
   var b=document.getElementById("btnTreeRefresh");if(b)b.onclick=loadTree;}
 }catch(e){box.innerHTML="<h3>🌳 Refer Team</h3><p>"+esc2(e.message)+"</p>";}
}
function cleanFake(){
 document.querySelectorAll("button").forEach(function(b){
  if(/Demo Refer|demo refer/i.test(b.textContent||""))b.style.display="none";});
 if(typeof S!=="undefined"&&S&&S.referTeam&&S.referTeam.length)S.referTeam=[];
}
setInterval(function(){cleanFake();},3000);
document.addEventListener("click",function(e){
 var b=e.target.closest?e.target.closest('[data-tab="refer"],[data-tab="khoroch"]'):null;
 if(b)setTimeout(function(){cleanFake();loadTree();
  if(window.SHERU_LIVE&&window.SHERU_LIVE.claim)window.SHERU_LIVE.claim().catch(function(){});},300);
});
setTimeout(function(){cleanFake();loadTree();},2500);
window.SHERU_REFER={tree:loadTree};
})();
