/* Sheru Bhai live: Firebase auth + cloud save + refer + leaderboard + wallet */
(function(){
"use strict";
var SET={startBalance:100000,priceMult:1,incomeMult:1,expenseMult:1,referBonus:1000000,commissionRate:10,commissionCap:25000,withdrawMin:100,weeklyCap:1000,announcement:"",prizes:"500,300,200,100,100,100,100,100,100,100"};
var user=null,doc=null,db=null,auth=null,saveT=null,dayEarned=0,ready=false;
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
     if(rc.exists&&rc.data().uid!==u.uid){referredBy=rc.data().uid;
       var rd=await db.collection("sheru_users").doc(referredBy).get();
       chain=[referredBy].concat((rd.exists&&rd.data().chain)||[]).slice(0,3);}}catch(e){}}
   S=freshState();S.balance=SET.startBalance;S.referCode=codeGen();
   S.profile={name:name,phone:phone,email:u.email};
   doc={name:name,email:u.email,phone:phone,referCode:S.referCode,referredBy:referredBy,chain:chain,banned:false,balance:S.balance,level:1,xp:0,score:score(),state:JSON.stringify(S),createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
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
 try{await db.collection("sheru_users").doc(user.uid).set({name:(S.profile&&S.profile.name)||doc.name,email:user.email,phone:(S.profile&&S.profile.phone)||doc.phone||"",referCode:S.referCode,referredBy:doc.referredBy||"",chain:doc.chain||[],banned:!!doc.banned,balance:Math.round(S.balance),level:levelInfo(S.xp).level,xp:S.xp,score:score(),state:JSON.stringify(S),updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});}catch(e){}}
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
window.SHERU_LIVE={save:saveNow,leaderboard:loadLeaderboard,settings:function(){return SET;}};
})();
