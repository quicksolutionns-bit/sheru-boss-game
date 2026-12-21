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
function t(en,bn,hi){return lang==="en"?en:lang==="hi"?(hi||en):bn;}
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

/* === FULL LANGUAGE: phrases + words EN / HI(Hinglish), BN = original === */
var PHRASES=[
["Taka Nai? Ekhane Theke Suru","No Money? Start Here","Paise Nahi? Yahan Se Shuru Karo"],
["Income Kothay?","Where is the Income?","Income Kahan Hai?"],
["Olpo Takar Business — Ekhon Thekei Income","Small-Money Business — Income From Now","Chhote Paise Ka Business — Abhi Se Income"],
["Olpo Takar Business","Small-Money Business","Chhote Paise Ka Business"],
["Daily Kaj — Taka Na Thakleo Income (instant)","Daily Work — Earn Even With No Money (instant)","Roz Ka Kaam — Paise Na Ho Tab Bhi Income (instant)"],
["Prothom 7 Diner Guide Mission","First 7 Days Guide Mission","Pehle 7 Din Ka Guide Mission"],
["Kothay Ki Ase?","Where is Everything?","Kahan Kya Hai?"],
["Ajker income (anumanik)","Today's income (est.)","Aaj ki income (andaza)"],
["Ajker khoroch (anumanik)","Today's expense (est.)","Aaj ka kharcha (andaza)"],
["Mot khoroch","Total spent","Kul kharcha"],["taka baki","money left","paise bache"],
["Ekhono kichu khoroch koro nai, Boss!","You have not spent anything yet, Boss!","Abhi kuch kharcha nahi kiya, Boss!"],
["Tomar ache","You own","Tumhare paas hai"],["Joma bhara","Saved rent","Jama kiraya"],
["Joma profit","Saved profit","Jama profit"],["Joma commission","Saved commission","Jama commission"],
["Joma tax","Saved tax","Jama tax"],["Collect Koro","Collect","Collect Karo"],["Collect koro","Collect","Collect karo"],
["Porer Din","Next Day","Agla Din"],["Porer din ferot asbe","Returns next day","Agli din wapas aayega"],
["Banano hoise","Built","Ban gaya"],["Banano hocche","Building now","Ban raha hai"],
["Kaj cholche","Work in progress","Kaam chal raha hai"],["Branch ache","Branch open","Branch hai"],
["Branch nai","No branch","Branch nahi hai"],["Branch Kholo","Open Branch","Branch Kholo"],
["Age empire e 1 ta business kholo, tarpor branch!","Open 1 empire business first, then a branch!","Pehle empire me 1 business kholo, phir branch!"],
["Branch khulle pin jolbe, protidin profit asbe!","Open a branch — pin lights up, daily profit comes!","Branch khologe to pin jalega, roz profit aayega!"],
["Sohor / Sorkar","City / Government","Sheher / Sarkar"],["Khoroch / Loan / Refer","Expenses / Loan / Refer","Kharcha / Loan / Refer"],
["Sheru Sajao","Dress Sheru","Sheru Sajao"],["Cha Dokandar","Tea Seller","Chai Wala"],
["Dokan Malik","Shop Owner","Dukaan Malik"],["Choto Businessman","Small Businessman","Chhota Businessman"],
["Boro Businessman","Big Businessman","Bada Businessman"],["Sohor Malik","City Owner","Sheher Malik"],
["Sheru Samrat","Sheru Emperor","Sheru Samrat"],["Account Khulo","Create Account","Account Kholo"],
["Login Koro","Log In","Login Karo"],["Tomar nam","Your name","Tumhara naam"],
["Password (kompokkhe 6)","Password (at least 6)","Password (kam se kam 6)"],
["Refer code (thakle)","Refer code (if you have one)","Refer code (agar hai)"],
["Account korlei game save hobe, leaderboard e nam uthbe.","Your game saves and your name goes on the leaderboard.","Account banate hi game save hoga, leaderboard me naam aayega."],
["1 lakh theke empire banao","Build an empire from 100,000","1 lakh se empire banao"],
["Game 1 crore = real ৳1","10,000,000 game money = real ৳1","Game 1 crore = asal ৳1"],
["Bazar kino, bet khelo, building banao, business kholo, nijer sohor sajao — dekho Sheru Bhai hoye koto taka khoroch ar income korte paro!","Buy things, play bets, build buildings, open businesses, build your own city — become Sheru Bhai and grow your empire!","Cheezein kharido, bet khelo, building banao, business kholo, apna sheher sajao — Sheru Bhai bankar empire banao!"],
["Kar theke koto taka ashlo","Who sent how much","Kis se kitna paisa aaya"],
["Amar Team Tree","My Team Tree","Meri Team Tree"],["Poribarer Chahida","Family Needs","Parivar Ki Zaroorat"],
["Monthly Khoroch","Monthly Expenses","Mahine Ka Kharcha"],["Daily Khabar","Daily Food","Roz Ka Khana"],
["Bari/Dokan Bhara","House/Shop Rent","Ghar/Dukaan Kiraya"],["Current Bill (Biddut)","Electricity Bill","Bijli Bill"],
["Pani / Gas / Internet","Water / Gas / Internet","Paani / Gas / Internet"],
["Kacha Mal / Stock","Raw Materials / Stock","Kachcha Maal / Stock"],
["Transport / Tel","Transport / Fuel","Transport / Tel"],["Maintenance / Meramot","Maintenance","Maintenance / Marammat"],
["Age Shodh Koro","Repay Early","Pehle Chukao"],["Chakri Dao","Give Job","Naukri Do"],
["Chatai Koro","Fire","Nikalo"],["Done Koro","Mark Done","Done Karo"],["Niyog Dao","Hire","Bharti Karo"],
["Sob Sell","Sell All","Sab Becho"],["Tour Dao","Go on Tour","Tour Karo"],
["Brand Nam/Color Dao","Set Brand Name/Color","Brand Naam/Color Do"],
["Kormi Nao","Hire Workers","Mazdoor Lo"],["Taka Tolo","Withdraw Money","Paise Nikalo"],
["Solve Koro","Solve It","Solve Karo"],["Fast Koro","Speed Up","Fast Karo"],
["Suru Koro","Start","Shuru Karo"],["Kine Dao","Buy It","Kharid Do"],
["Ad Dekho, Bonus Nao","Watch Ad, Get Bonus","Ad Dekho, Bonus Lo"],
["Refer Team Dekho","See Refer Team","Refer Team Dekho"],
["Account bondho kora hoise. Admin er sathe jogajog koro.","Account is banned. Contact admin.","Account band hai. Admin se sampark karo."],
["Load hocche","Loading","Load ho raha hai"],["Ekhono keu nai","No one yet","Abhi koi nahi"],
["Leaderboard load hoy nai","Leaderboard failed to load","Leaderboard load nahi hua"],
["Refer korlei","On every refer","Refer karte hi"],["bonus + 3 generation","bonus + 3 generations","bonus + 3 generation"],
["Commission Collect","Collect Commission","Commission Collect"],
["Joma commission nai","No saved commission","Jama commission nahi hai"],
["Minimum withdraw","Minimum withdraw","Minimum withdraw"],
["crore game taka","crore game money","crore game paisa"],
["bKash number daw","Enter bKash number","bKash number do"],
["Sothik bKash number daw","Enter a correct bKash number","Sahi bKash number do"],
["Withdraw request geche","Withdraw request sent","Withdraw request gaya"],
["admin check kore pathabe","admin will check and send","admin check karke bhejega"],
["Nam daw","Enter your name","Naam do"],["Refer theke","From refer","Refer se"],["ashlo","received","aaya"],
["Bhalo — kom interest","Good — low interest","Achha — kam interest"],
["Majhari","Medium","Beech ka"],["Kharap — kom loan","Bad — small loan","Kharab — kam loan"],
["Kisti miss","Missed installments","Kist miss"],["din baki","days left","din bache"],
["Anumanik khoroch","Estimated expense","Andaza kharcha"],
["Kinle poribar khushi","Buy it, family happy","Kharidoge to parivar khush"],
["sustho ache, full income","healthy, full income","sehat achhi, full income"],
["khida durbol — income kom hocche","hungry and weak — income is low","bhooke kamzor — income kam ho rahi hai"],
["poribar barle khabar khoroch barbe","bigger family = more food cost","parivar badhega to khana kharcha badhega"],
["suru te olpo, din/business barle barbe","low at first, grows with days/business","shuru me kam, din/business badhne par badhega"],
["Balance + sob sompod - loan","Balance + all wealth - loan","Balance + saari daulat - loan"],
["balance + sob sompod - loan","balance + all wealth - loan","balance + saari daulat - loan"],
["Bondhu ke refer code pathao","Send refer code to a friend","Dost ko refer code bhejo"],
["Bazar/Business e 1 ta kena","Buy 1 item/business","Bazaar/Business me 1 kharido"],
["Income collect koro","Collect income","Income collect karo"],
["Mission/Bonus check koro","Check mission/bonus","Mission/Bonus check karo"],
["Sheru Bhai (Tumi)","Sheru Bhai (You)","Sheru Bhai (Tum)"],
["Direct Bondhu","Direct Friend","Direct Dost"],["Bondhur Bondhu","Friend's Friend","Dost ka Dost"],
["Generation 1","Generation 1","Generation 1"],
["Brishti te kaj bondho","Rain stopped the work","Baarish me kaam band"],
["Kormi osustho","Worker is sick","Mazdoor beemar hai"],["Machine nosto","Machine broken","Machine kharab"],
["Material sesh","Materials finished","Material khatam"],
["kaj atke ache! Solve korte","work is stuck! To solve it costs","kaam atka hai! Solve karne me"],
["lagbe","is needed","lagega"],
["Level barle daily bonus o barbe","Higher level = bigger daily bonus","Level badhne par daily bonus bhi badhega"],
["Box khulle random prize — boro o hote pare!","Open the box for a random prize — could be big!","Box khologe to random prize — bada bhi ho sakta hai!"],
["Ajker box khola hoise","Today's box opened","Aaj ka box khul gaya"],
["Ajker box ready!","Today's box is ready!","Aaj ka box ready hai!"],
["Save code copy hoise","Save code copied","Save code copy ho gaya"],
["Choto Business Kholo","Open a Small Business","Chhota Business Kholo"],
["badam thela ba","peanut cart or","moongphali thela ya"],
["cha stall — olpo takay daily profit suru","tea stall — start daily profit with little money","chai stall — kam paise me daily profit shuru"],
["Kaj koro","Do work","Kaam karo"],["jomao","save up","jama karo"],
["Thela kino","Buy a cart","Thela kharido"],["Cha stall","Tea stall","Chai stall"],
["koyek din khelo, tarpor card dekho","play a few days, then see the card","kuch din khelo, phir card dekho"],
["ON (protidin)","ON (every day)","ON (roz)"],["OFF (sudhu mash seshe + ei button e)","OFF (month-end + this button only)","OFF (sirf mahine ke ant + is button par)"],
["Auto Summary Off Koro","Turn Auto Summary Off","Auto Summary Off Karo"],
["Auto Summary On Koro","Turn Auto Summary On","Auto Summary On Karo"],
["stock -1 din","stock -1 day","stock -1 din"],["KHIDA! taka chilo na","HUNGRY! no money","BHOOK! paise nahi the"],
["diner khabar","days of food","din ka khana"],["Age Profile tab e account kholo!","Create an account in Profile tab first!","Pehle Profile tab me account kholo!"],
["Sothik 11 digit bKash number dao!","Enter a correct 11-digit bKash number!","Sahi 11 digit bKash number do!"],
["Notun nam dao","Enter new name","Naya naam do"],
["Account khola hoise","Account created","Account ban gaya"],
["Bondhu join korlo! Refer bonus","Friend joined! Refer bonus","Dost join hua! Refer bonus"],
["Ad bonus pela","Ad bonus received","Ad bonus mila"],
["Withdraw request pathano hoise (demo)","Withdraw request sent (demo)","Withdraw request bheja gaya (demo)"],
["Refer commission collect","Refer commission collected","Refer commission collect"],
["Poribare notun sodossho elo! Ekhn","New family member! Now","Parivar me naya sadasya aaya! Ab"],
["jon — khabar khoroch barlo","people — food cost increased","log — khana kharcha badha"],
["Poribar ekhn","Family now","Parivar ab"],["jon — khabar khoroch","people — food cost","log — khana kharcha"],
["Day-end summary protidin dekhabe","Day-end summary will show every day","Day-end summary roz dikhega"],
["Day-end summary off — sudhu mash seshe dekhabe","Day-end summary off — month-end only","Day-end summary off — sirf mahine ke ant me dikhega"],
["Rasta jholmol korbe","Road will shine","Sadak chamkegi"],
["Vanga rasta thik koro","Fix the broken road","Tooti sadak theek karo"],
["Bacchader khelar park","Play park for kids","Bacchon ke khelne ka park"],
["Free school sobar jonno","Free school for everyone","Sab ke liye free school"],
["Boro hospital, free chikitsha","Big hospital, free treatment","Bada hospital, free ilaaj"],
["Nodir upor boro bridge","Big bridge over the river","Nadi par bada bridge"],
["Sobar ghore biddut","Electricity in every home","Har ghar me bijli"],
["Bishuddho panir line","Clean water line","Saaf paani ki line"],
["Fast internet sobar jonno","Fast internet for everyone","Sab ke liye fast internet"],
["Sohore metro rail line","Metro rail in the city","Sheher me metro rail line"],
["Onek beshi risk","Very high risk","Bahut zyada risk"],["Beshi risk","High risk","Zyada risk"],
["Kom risk","Low risk","Kam risk"],["Majhari risk","Medium risk","Beech ka risk"],
["porer din ferot","returns next day","agli din wapas"],
["ferot","return","wapas"],["theke +","to +","se +"]
];
var WORDS={
din:["day","din"],koro:["do","karo"],taka:["money","paisa"],theke:["from","se"],khoroch:["expense","kharcha"],
nai:["none","nahi"],kaj:["work","kaam"],khushi:["happiness","khushi"],mash:["month","mahina"],dao:["give","do"],
joma:["saved","jama"],suru:["start","shuru"],khabar:["food","khana"],sohor:["city","sheher"],protidin:["every day","roz"],
kisti:["installment","kist"],mot:["total","kul"],hoise:["done","ho gaya"],kholo:["open","kholo"],sob:["all","sab"],
manush:["people","log"],ferot:["return","wapas"],kore:["by doing","karke"],kino:["buy","kharido"],ache:["is there","hai"],
dokan:["shop","dukaan"],bondhu:["friend","dost"],hobe:["will be","hoga"],asbe:["will come","aayega"],na:["no","nahi"],
poribar:["family","parivar"],bhara:["rent","kiraya"],ekhono:["still","abhi bhi"],age:["first","pehle"],baki:["left","baki"],
cha:["tea","chai"],upohar:["gift","tohfa"],sesh:["end","khatam"],porer:["next","agla"],nao:["take","lo"],
lakh:["lakh","lakh"],dekho:["see","dekho"],notun:["new","naya"],shodh:["repay","chukao"],boro:["big","bada"],
choto:["small","chhota"],koto:["how much","kitna"],ekhane:["here","yahan"],bondho:["closed","band"],kormi:["worker","mazdoor"],
barbe:["will grow","badhega"],tomar:["your","tumhara"],lagbe:["needed","lagega"],banao:["build","banao"],ekhn:["now","ab"],
sompod:["wealth","daulat"],gari:["car","gaadi"],paba:["you will get","milega"],tarpor:["then","phir"],diye:["with","se"],
nam:["name","naam"],olpo:["little","kam"],holo:["became","ho gaya"],hole:["if done","ho to"],kom:["less","kam"],
kar:["whose","kis ka"],kena:["buying","kharidna"],chalu:["running","chalu"],abar:["again","phir"],beshi:["more","zyada"],
bazar:["market","bazaar"],ajker:["today's","aaj ka"],nije:["yourself","khud"],thakle:["if you have","ho to"],
bikri:["sale","bikri"],poribarer:["family's","parivar ka"],ke:["who","kaun"],dibe:["will give","dega"],
dine:["in a day","din me"],ek:["one","ek"],ekhon:["now","ab"],jon:["people","log"],manusher:["people's","logon ka"],
diner:["day's","din ka"],te:["in","me"],ar:["and","aur"],porjonto:["up to","tak"],korlei:["as soon as you do","karte hi"],
kombe:["will decrease","kam hoga"],bari:["house","ghar"],hoy:["is","hai"],jomi:["land","zameen"],banale:["if you build","banaoge to"],
khulle:["if you open","khologe to"],sudhu:["only","sirf"],banano:["building","banana"],korte:["to do","karne"],kine:["by buying","kharid kar"],
khelo:["play","khelo"],dhukbe:["will enter","aayega"],rag:["anger","gussa"],chahida:["need","zaroorat"],korle:["if you do","karoge to"],
jabe:["will go","jayega"],kono:["any","koi"],katbe:["will be cut"," katega"],rasta:["road","sadak"],thik:["fix","theek"],
seshe:["at the end","ant me"],keu:["anyone","koi"],khida:["hunger","bhook"],barle:["if it grows","badhne par"],
ajke:["today","aaj"],aste:["slowly","dheere"],hote:["to become","hone"],jomao:["save up","jama karo"],lav:["profit","munafa"],
kichu:["something","kuch"],ashlo:["came","aaya"],korlo:["did","kiya"],thakleo:["even if there is","ho tab bhi"],
dekhabe:["will show","dikhayega"],cholche:["running","chal raha hai"],hocche:["happening","ho raha hai"],
upore:["above","upar"],kamao:["earn","kamao"],ektu:["a little","thoda"],kal:["tomorrow","kal"],puro:["full","poora"],
ekta:["one","ek"],kora:["doing","karna"],bosao:["set up","lagao"],pore:["later","baad me"],nijer:["own","apna"],
hoye:["becoming","bankar"],malik:["owner","malik"],rakho:["keep","rakho"],sathe:["with","saath"],neya:["taking","lena"],
chakri:["job","naukri"],chatai:["fire","nikalna"],khao:["eat","khao"],tumi:["you","tum"],hisab:["calculation","hisaab"],
porishkar:["clear","saaf"],motamuti:["roughly","lagbhag"],nile:["if you take","loge to"],dite:["to give","dene"],
ki:["what","kya"],dorkar:["need","zaroorat"],newa:["taking","lena"],chara:["without","bina"],chal:["rice","chawal"],
dal:["lentils","dal"],basha:["home","ghar"],dilo:["gave","diya"],gelo:["went","gaya"],sorkar:["government","sarkar"],
khullo:["opened","khula"],komche:["decreasing","kam ho raha hai"],barlo:["increased","badha"],jog:["add","jodo"],
bhalo:["good","achha"],valo:["good","achha"],sundor:["beautiful","sundar"],sohoj:["easy","asaan"],kothin:["hard","mushkil"],
kothay:["where","kahan"],kivabe:["how","kaise"],keno:["why","kyon"],jodi:["if","agar"],tahole:["then","to"],
kintu:["but","lekin"],ebong:["and","aur"],niye:["with","lekar"],becha:["selling","bechna"],khoti:["loss","nuksan"],
dam:["price","daam"],birokto:["annoying","pareshan"],kosto:["hard work","mehnat"],kache:["near","paas"],
pathiye:["send","bhej kar"],ekhan:["here","yahan"],khub:["very","bahut"],proti:["every","har"],aro:["more","aur"],
majhe:["sometimes","kabhi"],chilo:["was","tha"],sothik:["correct","sahi"],thela:["cart","thela"],
dhuke:["enters","aata hai"],khela:["game","khel"],tar:["his/her","uska"],harla:["you lost","tum haare"],
paro:["you can","sak te ho"],pela:["got","mila"],brishti:["rain","baarish"],chaplei:["just tap","dabate hi"],
chaple:["if you tap","dabaoge to"],prothom:["first","pehla"],khelba:["you will play","kheloge"],
sustho:["healthy","sehatmand"],koyek:["a few","kuch"],dekhba:["you will see","dekhoge"],kinbe:["will buy","kharidega"],
kajer:["work's","kaam ka"],jaygay:["place","jagah"],baniye:["by making","bana kar"],meyad:["term","muddat"],
dujonei:["both","dono"],cheye:["than","se"],niyog:["hire","bharti"],tolo:["withdraw","nikalo"],atke:["stuck","atka"],
pare:["can","sakta hai"],sajano:["arranging","sajana"],thekei:["from itself","se hi"],korba:["you will do","karoge"],
majhari:["medium","beech ka"],kharap:["bad","kharab"],biddut:["electricity","bijli"],pani:["water","paani"],
kacha:["raw","kachcha"],mal:["goods","maal"],tel:["fuel","tel"],meramot:["repair","marammat"],
osudh:["medicine","dawa"],mayer:["mother's","maa ki"],bacchar:["child's","bacche ka"],boner:["sister's","behen ki"],
biye:["wedding","shaadi"],bouer:["wife's","biwi ka"],kapor:["clothes","kapde"],kaporer:["clothes","kapdon ki"],
goru:["cow","gaay"],grame:["in village","gaon me"],duniya:["world","duniya"],ghura:["tour","ghoomna"],
ekta2:["one","ek"],fuchka:["fuchka","golgappa"],singara:["samosa","samosa"],jamdani:["jamdani","jamdani"],
saree:["saree","saree"],kacchi:["kacchi","kacchi"],padmar:["Padma's","Padma ki"],ilish:["hilsa fish","ilish machhli"],
mudir:["grocery","kirana"],raja:["king","raja"],bariwala:["landlord","makaan malik"],jonosongkha:["population","aabadi"],
chikitsha:["treatment","ilaaj"],nodir:["river's","nadi ka"],upor:["above","upar"],sobar:["everyone's","sab ka"],
ghore:["home","ghar me"],bishuddho:["clean","saaf"],jonno:["for","ke liye"],vanga:["broken","tooti"],
jholmol:["shine","chamkegi"],bacchader:["kids'","bacchon ka"],khelar:["play","khelne ka"],
sagotom:["welcome","swagat"],bad:["skip","chhodo"],khela2:["play","khel"],
anumanik:["estimated","andaza"],kinle:["if you buy","kharidoge to"],kete:["cutting","kaat kar"],
amar:["my","mera"],parba:["you can","sakoge"],pathao:["send","bhejo"],bujhe:["understand","samjho"],
bujhlam:["got it","samajh gaya"],khele:["by playing","khel kar"],khelte:["to play","khelne"],
prothome:["first","pehle"],bondhuder:["friends","doston ko"],ghuriye:["spin","ghuma kar"],tomake:["you","tumhe"],
sommanona:["honorarium","samman"],barale:["if increased","badhane se"],korbe:["will do","karega"],gosol:["bath","nahana"],
megher:["cloud's","badal ke"],dip:["island","dweep"],nodi:["river","nadi"],samne:["in front","saamne"],
ghure:["touring","ghoom kar"],aso:["come","aao"],tara:["they","woh"],anbe:["will bring","layenge"],
banailo:["built","banaya"],faka:["empty","khaali"],somudre:["in the sea","samundar me"],thaka:["staying","rehna"],
hajar:["thousand","hazaar"],chaka:["wheel","pahiya"],ghurano:["spin","ghumana"],kome:["decreases","kam hota hai"],
jayega:["will go","jayega"],samjho:["understand","samjho"],lagao:["set","lagao"],chilo2:["was","tha"],
dekhano:["showing","dikhana"],pathano:["sent","bheja"],rakha:["kept","rakha"],kena2:["buying","kharidna"],
shikkha:["education","shiksha"],bondhur:["friend's","dost ka"],niche:["below","neeche"],
onek:["many","bahut"],risk2:["risk","risk"],er:["of","ka"],ta:["",""],ei:["this","yeh"],oi:["that","woh"]
};
function capLike(orig,repl){if(!repl)return repl;
 if(orig.charAt(0)===orig.charAt(0).toUpperCase()&&orig.charAt(0)!==orig.charAt(0).toLowerCase())
  return repl.charAt(0).toUpperCase()+repl.slice(1);return repl;}

DICT.sort(function(a,b){return b[0].length-a[0].length;});
var orig=new WeakMap(),applying=false;
function tr(s){if(lang==="bn")return s;var out=s,idx=lang==="en"?1:2;
 for(var i=0;i<PHRASES.length;i++){if(out.indexOf(PHRASES[i][0])>-1)out=out.split(PHRASES[i][0]).join(PHRASES[i][idx]);}
 if(lang==="en")for(var j=0;j<DICT.length;j++){var _k=DICT[j][0];
  if(_k.length<=4){out=out.replace(new RegExp("\\b"+_k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","g"),DICT[j][1]);}
  else if(out.indexOf(_k)>-1)out=out.split(_k).join(DICT[j][1]);}
 out=out.replace(/[A-Za-z]+/g,function(w){var e=WORDS[w.toLowerCase()];
  if(!e)return w;var r=lang==="en"?e[0]:e[1];return capLike(w,r);});
 out=out.replace(/\s{2,}/g," ");
 return out;}
function applyLang(){
 if(applying)return;applying=true;
 try{
  document.documentElement.lang=lang==="en"?"en":lang==="hi"?"hi":"bn";
  var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
   var p=n.parentElement;if(!p)return NodeFilter.FILTER_REJECT;
   if(p.closest("script,style"))return NodeFilter.FILTER_REJECT;
   return n.nodeValue.trim()?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;}});
  var nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(function(n){var rec=orig.get(n);
   if(!rec||(n.nodeValue!==rec.want&&n.nodeValue!==rec.base))rec={base:n.nodeValue,want:n.nodeValue};
   var want=lang==="bn"?rec.base:tr(rec.base);rec.want=want;orig.set(n,rec);
   if(n.nodeValue!==want)n.nodeValue=want;});
  document.querySelectorAll("input[placeholder],textarea[placeholder]").forEach(function(inp){
   if(!inp.dataset.origPh||inp.placeholder!==inp.dataset.wantPh&&inp.placeholder!==inp.dataset.origPh){
     inp.dataset.origPh=inp.placeholder;}
   inp.dataset.wantPh=lang==="bn"?inp.dataset.origPh:tr(inp.dataset.origPh);
   inp.placeholder=inp.dataset.wantPh;});
  document.querySelectorAll("[title],[aria-label]").forEach(function(elm){
   ["title","aria-label"].forEach(function(a){var v=elm.getAttribute(a);if(!v)return;
    var k="orig_"+a.replace("-","_"),wk="want_"+a.replace("-","_");
    if(!elm.dataset[k]||(v!==elm.dataset[wk]&&v!==elm.dataset[k]))elm.dataset[k]=v;
    elm.dataset[wk]=lang==="bn"?elm.dataset[k]:tr(elm.dataset[k]);
    elm.setAttribute(a,elm.dataset[wk]);});});
  if(document.title&&!document.title.includes("Sheru"))document.title="Sheru Bhai Life Simulator";
 }finally{applying=false;}
}
/* top bar buttons */
var bar=document.getElementById("sheruBar");
var btns=document.createElement("span");btns.className="barBtns";
btns.innerHTML='<button id="btnMenu">☰ Menu</button><button id="btnLang">'+(lang==="en"?"🌐 EN":lang==="hi"?"🌐 HI":"🌐 BN")+'</button><button id="btnCur">'+(cur==="usd"?"$ USD":"৳ BDT")+'</button><button id="btnHelp">❓ Help</button>';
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
 document.getElementById("drawerTitle").textContent=t("☰ All Sections — tap one","☰ Sob Section — ekta te tap koro","☰ Saare Section — ek par tap karo");
 var grid=document.getElementById("menuGrid");grid.innerHTML="";
 var seen={};
 document.querySelectorAll(".tab-btn[data-tab]").forEach(function(b){
  var id=b.getAttribute("data-tab");if(seen[id])return;seen[id]=1;
  var lbl=TABLBL[id]||[b.textContent.trim(),""];
  var btn=document.createElement("button");if(b.classList.contains("active"))btn.className="on";
  btn.innerHTML=(lang==="bn"?b.textContent.trim():lbl[0])+"<small>"+(lang==="bn"?"":lbl[1])+"</small>";
  btn.onclick=function(){gotoTab2(id);};grid.appendChild(btn);});
 drawer.classList.add("open");
}
drawer.addEventListener("click",function(e){if(e.target===drawer)drawer.classList.remove("open");});
document.getElementById("btnMenu").onclick=openDrawer;
/* bottom nav: Home Income Work Shop Profile */
var nav=document.getElementById("bottomNav");
var BNAV=[["home","🏠","Home","Home","Home"],["empire","💰","Income","Income","Income"],["home","💪","Work","Kaj","Kaam"],["bazar","🛒","Shop","Bazar","Dukaan"],["profile","👤","Profile","Profile","Profile"]];
function renderBottom(){nav.innerHTML=BNAV.map(function(x,i){
 return '<button data-go="'+x[0]+'" data-i="'+i+'">'+x[1]+'<br>'+(lang==="en"?x[2]:lang==="hi"?x[4]:x[3])+'</button>';}).join("");}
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
 var html='<h3>'+t("🧭 How to Play — Follow the Steps","🧭 Kivabe Khelba — Step Follow Koro","🧭 Kaise Khele — Step Follow Karo")+'</h3><div class="guideSteps">'+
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
  n.textContent=t("✅ Profit auto-collects to your balance every day — no button needed","✅ Profit protidin nije nije balance e dhuke — button lagbe na","✅ Profit roz khud balance me aata hai — button nahi chahiye");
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
 if(total>0){var _m=growMult(),_bonus=Math.round(total*(_m-1));
  if(_bonus>0){parts.push("📈 Grow ×"+_m.toFixed(2)+" "+fmt(_bonus));total+=_bonus;}
  S.balance+=total;if(window.__addDayEarned)window.__addDayEarned(total);
  if(!silent&&typeof toast==="function")toast(t("💰 Auto-collected: ","💰 Auto-collect holo: ")+"<span class='gold'>"+fmt(total)+"</span><br><small>"+parts.join(" · ")+"</small>");
  if(typeof renderAll==="function")renderAll(false);}
 return total;
}
var _nd=window.nextDay;
window.nextDay=function(m){var _before=(typeof S!=="undefined"&&S)?(S.earned||0):0;_nd(m);
 setTimeout(function(){var _got=autoCollect(false);
  if(typeof S!=="undefined"&&S){S.incomeHistory=S.incomeHistory||[];
   S.incomeHistory.push(Math.max(_got,(S.earned||0)-_before));
   if(S.incomeHistory.length>30)S.incomeHistory=S.incomeHistory.slice(-30);}
  injectGrow();
 if(window.SHERU_LIVE&&window.SHERU_LIVE.claim)window.SHERU_LIVE.claim().catch(function(){});},60);};
setInterval(function(){var ov=document.getElementById("sheruAuth");
 if(ov&&ov.style.display!=="none")return;autoCollect(false);},8000);

/* === INCOME GROW PATH: Kaj -> Choto -> Dokan -> Branch -> Empire -> Building -> Sohor === */
function growStages(){
 var cnt=function(o){var t=0;for(var k in (o||{}))t+=o[k]||0;return t;};
 var empStep=0,branches=0;
 if(typeof S!=="undefined"&&S&&S.empire)for(var k in S.empire){empStep=Math.max(empStep,S.empire[k].step||0);branches+=S.empire[k].branches||0;}
 var worked=(typeof S!=="undefined"&&S&&((S.earned||0)>0||(S.day||1)>1));
 return [
  {icon:"💪",en:"Work",bn:"Kaj",hi:"Kaam",done:!!worked,tab:"home",goal:["Do daily work","Daily kaj koro","Roz ka kaam karo"]},
  {icon:"🌱",en:"Small Business",bn:"Choto Business",hi:"Chhota Business",done:cnt(S&&S.smallBiz)+cnt(S&&S.microBiz)>0,tab:"home",goal:["Buy a tea stall / cart","Cha stall / thela kino","Chai stall / thela kharido"]},
  {icon:"🏪",en:"Shop",bn:"Dokan",hi:"Dukaan",done:cnt(S&&S.biz)>0||empStep>=1,tab:"business",goal:["Open a shop","Ekta dokan kholo","Ek dukaan kholo"]},
  {icon:"🏬",en:"Branch",bn:"Branch",hi:"Branch",done:branches>0,tab:"empire",goal:["Open a branch in another city","Onno sohore branch kholo","Doosre sheher me branch kholo"]},
  {icon:"🏭",en:"Empire",bn:"Empire",hi:"Empire",done:empStep>=3,tab:"empire",goal:["Upgrade empire to step 3+","Empire step 3+ e upgrade koro","Empire step 3+ tak upgrade karo"]},
  {icon:"🏢",en:"Building",bn:"Building",hi:"Building",done:cnt(S&&S.buildings)>0,tab:"building",goal:["Buy a building for rent","Bharar jonno building kino","Kiraye ke liye building kharido"]},
  {icon:"🏙️",en:"City",bn:"Sohor",hi:"Sheher",done:cnt(S&&S.city)>0,tab:"sohor",goal:["Build road / school / hospital","Rasta / school / hospital banao","Sadak / school / hospital banao"]}
 ];}
function growMult(){
 if(typeof S==="undefined"||!S)return 1;
 var st=growStages(),done=st.filter(function(x){return x.done;}).length;
 var fund=Math.min(0.5,(S.growFund||0)/2000000);
 return Math.round((1+done*0.10+fund)*100)/100;}
function injectGrow(){
 var home=document.getElementById("panel-home");if(!home||typeof S==="undefined"||!S)return;
 var card=document.getElementById("growCard");
 if(!card){card=document.createElement("div");card.id="growCard";card.className="livebox";
  var g=document.getElementById("guideCard");if(g)g.after(card);else home.prepend(card);}
 var st=growStages(),done=st.filter(function(x){return x.done;}).length;
 var next=st.filter(function(x){return !x.done;})[0];
 var mult=growMult(),hist=(S.incomeHistory||[]).slice(-7);
 var maxH=Math.max.apply(null,hist.concat([1]));
 var bars=hist.length?hist.map(function(v){return '<div title="'+fmt(v)+'" style="flex:1;background:linear-gradient(#22b364,#15803d);border-radius:6px 6px 0 0;height:'+Math.max(8,Math.round(v/maxH*64))+'px"></div>';}).join("")
  :'<p>'+t("Income chart will grow day by day","Income chart din din barbe","Income chart din din badhega")+'</p>';
 var steps=st.map(function(x,i){
  var nm=lang==="en"?x.en:lang==="hi"?x.hi:x.bn;
  return '<button data-growtab="'+x.tab+'" style="flex:1;min-width:72px;padding:8px 4px;border-radius:12px;border:2px solid '+(x.done?"#22b364":(next===x?"#f2b705":"#ddd"))+';background:'+(x.done?"#e9fbef":(next===x?"#fff8e1":"#fff"))+';font-weight:800;font-size:.78rem">'+x.icon+"<br>"+nm+"<br>"+(x.done?"✅ +10%":(next===x?"🎯":"🔒"))+"</button>";}).join("");
 var goalTxt=next?(lang==="en"?next.goal[0]:lang==="hi"?next.goal[2]:next.goal[1])
  :t("All stages done — you are Sheru Emperor!","Sob stage sesh — tumi Sheru Samrat!","Saare stage khatam — tum Sheru Samrat ho!");
 var html='<h3>'+t("📈 Income Grow Path","📈 Income Grow Path","📈 Income Grow Path")+' · ×'+mult.toFixed(2)+'</h3>'+
  '<p>'+t("Each stage adds +10% income. Profit auto-collects daily with this multiplier.","Proti stage e income +10%. Profit protidin ei multiplier shoho auto-collect hoy.","Har stage par income +10%. Profit roz is multiplier ke saath auto-collect hota hai.")+'</p>'+
  '<div style="display:flex;gap:6px;flex-wrap:wrap">'+steps+'</div>'+
  '<p><b>🎯 '+t("Next income goal","Porer income goal","Agla income goal")+':</b> '+goalTxt+'</p>'+
  '<div style="background:#eee;border-radius:99px;height:14px;overflow:hidden"><div style="height:100%;width:'+Math.round(done/7*100)+'%;background:linear-gradient(90deg,#22b364,#f2b705)"></div></div>'+
  '<p>'+done+'/7 '+t("stages","stage","stage")+' · '+t("Daily income","Daily income","Roz ki income")+': <b>'+fmt((typeof dailyIncome==="function"?dailyIncome():0)*mult)+'</b> · '+t("Grow Fund","Grow Fund","Grow Fund")+': <b>'+fmt(S.growFund||0)+'</b></p>'+
  '<h4>📊 '+t("Last 7 days income","Sesh 7 diner income","Pichhle 7 din ki income")+'</h4>'+
  '<div style="display:flex;gap:6px;align-items:flex-end;height:72px">'+bars+'</div>'+
  '<button class="big-btn green" id="btnReinvest">🔁 '+t("Reinvest 10% Balance — Grow Faster","Balance er 10% Reinvest — Taratari Grow","Balance ka 10% Reinvest — Jaldi Grow")+'</button>';
 if(card.innerHTML!==html){card.innerHTML=html;
  card.querySelectorAll("[data-growtab]").forEach(function(b){b.onclick=function(){gotoTab2(b.dataset.growtab);};});
  var rb=document.getElementById("btnReinvest");
  if(rb)rb.onclick=function(){var amt=Math.floor((S.balance||0)*0.10);
   if(amt<1000){if(typeof toast==="function")toast(t("Need at least 10,000 balance to reinvest","Reinvest korte kompokkhe 10,000 balance lagbe","Reinvest ke liye kam se kam 10,000 balance chahiye"));return;}
   S.balance-=amt;S.growFund=(S.growFund||0)+amt;
   if(typeof toast==="function")toast("🔁 "+t("Reinvested","Reinvest holo","Reinvest hua")+" <span class='gold'>"+fmt(amt)+"</span> · ×"+growMult().toFixed(2));
   if(typeof renderAll==="function")renderAll(true);injectGrow();applyLang();};}
}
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
 lang=lang==="en"?"bn":lang==="bn"?"hi":"en";localStorage.setItem("sheru_lang",lang);
 this.textContent=lang==="en"?"🌐 EN":lang==="hi"?"🌐 HI":"🌐 BN";renderBottom();injectGuide();injectGrow();applyLang();
 if(typeof renderAll==="function")renderAll(false);setTimeout(applyLang,80);};
document.getElementById("btnCur").onclick=function(){
 cur=cur==="usd"?"bdt":"usd";localStorage.setItem("sheru_cur",cur);
 this.textContent=cur==="usd"?"$ USD":"৳ BDT";
 if(typeof renderAll==="function")renderAll(false);setTimeout(function(){injectGuide();applyLang();},80);};
/* keep UI updated after renders */
var _ra=window.renderAll;
window.renderAll=function(p){_ra(p);setTimeout(function(){injectGuide();injectGrow();hideCollect();applyLang();},30);};
var moT=null;
new MutationObserver(function(){if(applying)return;clearTimeout(moT);
 moT=setTimeout(function(){injectGuide();injectGrow();hideCollect();applyLang();},250);})
 .observe(document.body,{childList:true,subtree:true});
setTimeout(function(){injectGuide();injectGrow();hideCollect();applyLang();autoCollect(true);},500);
window.SHERU_GLOBAL={autoCollect:autoCollect,openDrawer:openDrawer,showTutorial:showTutorial,growMult:growMult,injectGrow:injectGrow,tr:tr,applyLang:applyLang,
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

/* === FUN: quest chain, spin/streak, achievement, story, challenge, surprise === */
(function(){
"use strict";
function lang(){return window.SHERU_GLOBAL?window.SHERU_GLOBAL.lang():"en";}
function L(en,bn,hi){var l=lang();return l==="en"?en:l==="hi"?hi:bn;}
function cnt(o){var t=0;for(var k in (o||{}))t+=o[k]||0;return t;}
function empStep(){var m=0;if(S&&S.empire)for(var k in S.empire)m=Math.max(m,S.empire[k].step||0);return m;}
function branches(){var t=0;if(S&&S.empire)for(var k in S.empire)t+=S.empire[k].branches||0;return t;}
var style=document.createElement("style");style.textContent=
".funCard{background:linear-gradient(135deg,#fff8e1,#e9fbef);border:2px solid #f2b705;border-radius:18px;padding:14px;margin:12px 0}"+
".funBar{background:#e5e7eb;border-radius:99px;height:14px;overflow:hidden}.funBar>div{height:100%;background:linear-gradient(90deg,#22b364,#f2b705);transition:width .6s}"+
"@keyframes funPulse{0%,100%{transform:scale(1);box-shadow:0 0 0 0 rgba(242,183,5,.7)}50%{transform:scale(1.06);box-shadow:0 0 0 10px rgba(242,183,5,0)}}"+
".funGlow{animation:funPulse 1s infinite!important;border-color:#f2b705!important}"+
"@keyframes funBounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}.funBounce{display:inline-block;animation:funBounce .8s infinite}"+
"#funPop{position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;z-index:9999;padding:18px}"+
"#funPop.open{display:flex}#funPop .box{background:#fff;border-radius:22px;padding:24px;text-align:center;max-width:380px;width:100%;animation:funBounce .6s}"+
"#surpriseBox{position:fixed;right:16px;bottom:96px;z-index:9998;font-size:3rem;background:none;border:none;cursor:pointer;animation:funBounce .7s infinite;filter:drop-shadow(0 6px 12px rgba(0,0,0,.35))}";
document.head.appendChild(style);
var pop=document.createElement("div");pop.id="funPop";document.body.appendChild(pop);
function beep(f,d){try{var C=window.AudioContext||window.webkitAudioContext;if(!C)return;
 var ctx=beep.ctx||(beep.ctx=new C()),o=ctx.createOscillator(),g=ctx.createGain();
 o.frequency.value=f||880;o.type="sine";g.gain.setValueAtTime(.12,ctx.currentTime);
 g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+(d||.25));
 o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+(d||.25));}catch(e){}}
function celebrate(title,body,reward){
 pop.innerHTML='<div class="box"><div style="font-size:3.4rem" class="funBounce">🎉</div><h2>'+title+'</h2><p>'+body+'</p>'+
 (reward?'<p><b class="gold">+'+fmt(reward)+'</b></p>':"")+
 '<button class="big-btn green" id="funPopOk">'+L("Awesome!","Darun!","Badhiya!")+'</button></div>';
 pop.classList.add("open");beep(880,.3);setTimeout(function(){beep(1174,.35);},160);
 if(typeof confetti==="function")confetti(90);
 document.getElementById("funPopOk").onclick=function(){pop.classList.remove("open");};}
pop.addEventListener("click",function(e){if(e.target===pop)pop.classList.remove("open");});

var QUESTS=[
 {icon:"💪",tab:"home",reward:1000,en:"Do your first daily work",bn:"Prothom daily kaj koro",hi:"Pehla roz ka kaam karo",check:function(){return (S.earned||0)>0||(S.day||1)>1;}},
 {icon:"🌱",tab:"home",reward:2000,en:"Buy a small business (cart / tea stall)",bn:"Choto business kino (thela / cha stall)",hi:"Chhota business kharido (thela / chai stall)",check:function(){return cnt(S.smallBiz)+cnt(S.microBiz)>0;}},
 {icon:"🍚",tab:"bazar",reward:1500,en:"Stock 3+ days of family food",bn:"Poribarer 3+ diner khabar stock koro",hi:"Parivar ka 3+ din ka khana stock karo",check:function(){return (S.foodStock||0)>=3;}},
 {icon:"🏪",tab:"business",reward:5000,en:"Open your first shop",bn:"Prothom dokan kholo",hi:"Apni pehli dukaan kholo",check:function(){return cnt(S.biz)>0||empStep()>=1;}},
 {icon:"👫",tab:"refer",reward:5000,en:"Share your refer link (get 1 friend)",bn:"Refer link share koro (1 bondhu ano)",hi:"Refer link share karo (1 dost lao)",check:function(){return (S.referCount||0)>0;}},
 {icon:"🏬",tab:"empire",reward:20000,en:"Open a branch in another city",bn:"Onno sohore branch kholo",hi:"Doosre sheher me branch kholo",check:function(){return branches()>0;}},
 {icon:"🏢",tab:"building",reward:50000,en:"Buy a building for rent income",bn:"Bharar jonno building kino",hi:"Kiraye ke liye building kharido",check:function(){return cnt(S.buildings)>0;}},
 {icon:"🏭",tab:"empire",reward:100000,en:"Upgrade empire to step 3",bn:"Empire step 3 e upgrade koro",hi:"Empire step 3 tak upgrade karo",check:function(){return empStep()>=3;}},
 {icon:"🏙️",tab:"sohor",reward:200000,en:"Build road + school + hospital",bn:"Rasta + school + hospital banao",hi:"Sadak + school + hospital banao",check:function(){return S.city&&S.city.rasta&&S.city.cschool&&S.city.hospital;}},
 {icon:"👑",tab:"rank",reward:1000000,en:"Reach Level 6 — City Owner",bn:"Level 6 e jao — Sohor Malik",hi:"Level 6 tak jao — Sheher Malik",check:function(){return typeof levelInfo==="function"&&levelInfo(S.xp).level>=6;}}
];
var STORY=[
 ["☕ Chapter 1: Tea Seller","Sheru starts with a small tea stall and a big dream.","☕ Chapter 1: Cha Dokandar","Sheru choto cha stall ar boro sopno niye suru kore.","☕ Chapter 1: Chai Wala","Sheru chhoti chai stall aur bade sapne se shuru karta hai."],
 ["🏪 Chapter 2: Shop Owner","The stall becomes a shop. People know Sheru's name.","🏪 Chapter 2: Dokan Malik","Stall theke dokan holo. Manush Sheru r nam chine.","🏪 Chapter 2: Dukaan Malik","Stall dukaan ban gaya. Log Sheru ka naam jaante hain."],
 ["💼 Chapter 3: Small Businessman","Branches open in new cities. Money starts growing.","💼 Chapter 3: Choto Businessman","Notun sohore branch khullo. Taka barte suru korlo.","💼 Chapter 3: Chhota Businessman","Naye sheheron me branch khule. Paisa badhne laga."],
 ["🏭 Chapter 4: Big Businessman","Factory, hotel, empire — Sheru is now a big name.","🏭 Chapter 4: Boro Businessman","Factory, hotel, empire — Sheru ekhn boro nam.","🏭 Chapter 4: Bada Businessman","Factory, hotel, empire — Sheru ab bada naam hai."],
 ["👑 Chapter 5: Area Boss","Guards, cars, respect — the area salutes Sheru.","👑 Chapter 5: Area Boss","Guard, gari, somman — elaka Sheru ke salam dey.","👑 Chapter 5: Area Boss","Guard, gaadi, izzat — ilaaka Sheru ko salaam karta hai."],
 ["🏙️ Chapter 6: City Owner","Roads, school, hospital — Sheru builds his own city.","🏙️ Chapter 6: Sohor Malik","Rasta, school, hospital — Sheru nijer sohor banay.","🏙️ Chapter 6: Sheher Malik","Sadak, school, hospital — Sheru apna sheher banata hai."],
 ["🦁 Chapter 7: Sheru Boss","Airline, movie, university — the lion rules.","🦁 Chapter 7: Sheru Boss","Airline, movie, university — singho rajotto kore.","🦁 Chapter 7: Sheru Boss","Airline, movie, university — sher raj karta hai."],
 ["👑 Chapter 8: Sheru Emperor","From tea stall to emperor. The legend is complete!","👑 Chapter 8: Sheru Samrat","Cha stall theke samrat. Golpo sesh, kingbodonti suru!","👑 Chapter 8: Sheru Samrat","Chai stall se samrat. Kahani khatam, legend shuru!"]
];
var ACH=[
 {id:"earn1",icon:"💰",en:"First Income",bn:"Prothom Income",hi:"Pehli Income",check:function(){return (S.earned||0)>0;}},
 {id:"biz1",icon:"🏪",en:"First Shop",bn:"Prothom Dokan",hi:"Pehli Dukaan",check:function(){return cnt(S.biz)>0||empStep()>=1;}},
 {id:"bal1m",icon:"🤑",en:"10 Lakh Balance",bn:"10 Lakh Balance",hi:"10 Lakh Balance",check:function(){return (S.balance||0)>=1000000;}},
 {id:"bal1c",icon:"👑",en:"1 Crore Balance",bn:"1 Crore Balance",hi:"1 Crore Balance",check:function(){return (S.balance||0)>=10000000;}},
 {id:"city1",icon:"🏙️",en:"City Builder",bn:"Sohor Banano Suru",hi:"Sheher Banana Shuru",check:function(){return cnt(S.city)>0;}},
 {id:"refer1",icon:"👫",en:"First Friend",bn:"Prothom Bondhu",hi:"Pehla Dost",check:function(){return (S.referCount||0)>0;}},
 {id:"day7",icon:"📅",en:"7 Days Played",bn:"7 Din Khela",hi:"7 Din Khela",check:function(){return (S.day||1)>=7;}},
 {id:"lvl5",icon:"⭐",en:"Level 5 Boss",bn:"Level 5 Boss",hi:"Level 5 Boss",check:function(){return typeof levelInfo==="function"&&levelInfo(S.xp).level>=5;}}
];
function ensure(){if(typeof S==="undefined"||!S)return false;
 S.questIdx=S.questIdx||0;S.achDone=S.achDone||{};S.incomeHistory=S.incomeHistory||[];return true;}
function checkAch(){if(!ensure())return;
 ACH.forEach(function(a){if(!S.achDone[a.id]&&a.check()){S.achDone[a.id]=S.day;
  celebrate("🏆 "+L("Achievement Unlocked!","Achievement Unlock!","Achievement Unlock!"),
   a.icon+" <b>"+L(a.en,a.bn,a.hi)+"</b>",0);}});}
var lastLevel=0;
function checkLevel(){if(!ensure()||typeof levelInfo!=="function")return;
 var lv=levelInfo(S.xp).level;
 if(lastLevel&&lv>lastLevel){var st=STORY[Math.min(lv,8)-1];
  celebrate("🎊 "+L("Level Up!","Level Up!","Level Up!"),
   L("You are now Level ","Tumi ekhn Level ","Tum ab Level ")+lv+" — <b>"+(lang()==="en"?st[0]:lang()==="hi"?st[4]:st[2])+"</b>",lv*5000);
  S.balance+=lv*5000;}
 lastLevel=lv;}
function challenge(){
 var list=[
  {icon:"💪",en:"Earn money today",bn:"Ajke taka kamao",hi:"Aaj paisa kamao",target:1000,prog:function(){return Math.min(1000,S.dayEarnedFun||0);}},
  {icon:"🛒",en:"Own 3 small businesses",bn:"3 ta choto business rakho",hi:"3 chhote business rakho",target:3,prog:function(){return cnt(S.smallBiz)+cnt(S.microBiz);}},
  {icon:"🏪",en:"Grow balance to 2 lakh",bn:"Balance 2 lakh koro",hi:"Balance 2 lakh karo",target:200000,prog:function(){return S.balance||0;}},
  {icon:"🎯",en:"Finish today's quest step",bn:"Ajker quest step sesh koro",hi:"Aaj ka quest step khatam karo",target:1,prog:function(){var q=QUESTS[S.questIdx||0];return q&&q.check()?1:0;}}
 ];
 return list[(S.day||1)%list.length];}
function injectFun(){
 var home=document.getElementById("panel-home");if(!home||!ensure())return;
 var card=document.getElementById("funCard");
 if(!card){card=document.createElement("div");card.id="funCard";card.className="funCard";
  var g=document.getElementById("growCard");if(g)g.after(card);else home.prepend(card);}
 var qi=Math.min(S.questIdx||0,QUESTS.length),q=QUESTS[qi];
 var lv=typeof levelInfo==="function"?levelInfo(S.xp):{level:1,xpIn:0,xpNext:100};
 var st=STORY[Math.min(lv.level,8)-1],ch=challenge();
 var spinDone=S.spinDay===S.day,streak=S.loginStreak||0;
 var html='<h3>🎮 '+L("Quest Chain — Step by Step","Quest Chain — Dhappe Dhappe","Quest Chain — Step by Step")+'</h3>'+
  '<div class="funBar"><div style="width:'+Math.round(qi/QUESTS.length*100)+'%"></div></div>'+
  '<p>'+qi+'/'+QUESTS.length+' '+L("quests done","quest sesh","quest khatam")+'</p>';
 if(q){var ready=q.check();
  html+='<p style="font-size:1.05rem"><span class="funBounce">👉</span> '+q.icon+' <b>'+L(q.en,q.bn,q.hi)+'</b> · +'+fmt(q.reward)+'</p>'+
  (ready?'<button class="big-btn green funGlow" id="btnQuestClaim">🎁 '+L("Claim Quest Reward","Quest Reward Nao","Quest Reward Lo")+'</button>'
        :'<button class="big-btn funGlow" id="btnQuestGo">➡️ '+L("Go — Do This Now","Jao — Ekhn Eta Koro","Jao — Abhi Yeh Karo")+'</button>');
 }else html+='<p>👑 '+L("All quests complete, Emperor!","Sob quest sesh, Samrat!","Saare quest khatam, Samrat!")+'</p>';
 html+='<hr><h4>'+(lang()==="en"?st[0]:lang()==="hi"?st[4]:st[2])+'</h4><p>'+(lang()==="en"?st[1]:lang()==="hi"?st[5]:st[3])+'</p>'+
  '<div class="funBar"><div style="width:'+Math.round(lv.level/8*100)+'%"></div></div><p>Level '+lv.level+'/8</p>'+
  '<h4>⚡ '+L("Mini Challenge","Mini Challenge","Mini Challenge")+': '+ch.icon+' '+L(ch.en,ch.bn,ch.hi)+'</h4>'+
  '<div class="funBar"><div style="width:'+Math.min(100,Math.round(ch.prog()/ch.target*100))+'%"></div></div>'+
  '<p>'+fmt(Math.min(ch.prog(),ch.target))+' / '+fmt(ch.target)+
  (ch.prog()>=ch.target&&S.challengeClaimDay!==S.day?' <button class="big-btn green" id="btnChClaim">🎁 +'+fmt(3000)+'</button>':"")+'</p>'+
  '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
  '<button class="big-btn '+(spinDone?"":"funGlow")+'" id="btnSpin" '+(spinDone?"disabled":"")+'>🎡 '+L("Daily Spin","Daily Spin","Daily Spin")+(spinDone?" ✅":"")+'</button>'+
  '<button class="big-btn" id="btnStreak">🔥 '+L("Streak","Streak","Streak")+' '+streak+' '+L("days","din","din")+'</button></div>'+
  '<p>🏆 '+Object.keys(S.achDone).length+'/'+ACH.length+' '+L("achievements","achievement","achievement")+'</p>';
 if(card.innerHTML!==html){card.innerHTML=html;
  var go=document.getElementById("btnQuestGo");
  if(go)go.onclick=function(){beep(660,.15);
   var b=document.querySelector('.tab-btn[data-tab="'+q.tab+'"]');if(b)b.click();
   window.scrollTo({top:0,behavior:"smooth"});};
  var cl=document.getElementById("btnQuestClaim");
  if(cl)cl.onclick=function(){S.balance+=q.reward;S.questIdx=qi+1;beep(990,.3);
   celebrate("✅ "+L("Quest Complete!","Quest Sesh!","Quest Khatam!"),
    q.icon+" "+L(q.en,q.bn,q.hi)+"<br>👉 "+L("Next quest unlocked!","Porer quest unlock!","Agla quest unlock!"),q.reward);
   if(typeof renderAll==="function")renderAll(true);injectFun();};
  var cc=document.getElementById("btnChClaim");
  if(cc)cc.onclick=function(){S.challengeClaimDay=S.day;S.balance+=3000;
   celebrate("⚡ "+L("Challenge Done!","Challenge Sesh!","Challenge Khatam!"),ch.icon+" "+L(ch.en,ch.bn,ch.hi),3000);
   if(typeof renderAll==="function")renderAll(true);injectFun();};
  var sp=document.getElementById("btnSpin");
  if(sp)sp.onclick=function(){S.spinDay=S.day;
   var prizes=[500,1000,2000,500,5000,1000,10000,2000];
   var win=prizes[Math.floor(Math.random()*prizes.length)];S.balance+=win;
   celebrate("🎡 "+L("Daily Spin","Daily Spin","Daily Spin"),
    L("You won","Tumi jitle","Tum jeete"),win);
   if(typeof renderAll==="function")renderAll(true);injectFun();};
  var sb=document.getElementById("btnStreak");
  if(sb)sb.onclick=function(){
   if(S.streakClaimDay===S.day){if(typeof toast==="function")toast("🔥 "+L("Streak bonus already claimed today","Ajker streak bonus newa hoise","Aaj ka streak bonus le liya"));return;}
   S.streakClaimDay=S.day;var amt=500+streak*200;S.balance+=amt;
   celebrate("🔥 "+L("Streak Bonus","Streak Bonus","Streak Bonus"),
    streak+" "+L("days in a row — keep coming daily!","din tana — protidin aso!","din lagataar — roz aao!"),amt);
   if(typeof renderAll==="function")renderAll(true);injectFun();};
 }
 /* highlight target in bottom nav */
 document.querySelectorAll("#bottomNav button").forEach(function(b){b.classList.remove("funGlow");});
 if(q){var map={home:0,empire:1,bazar:2,profile:4};
  var btns=document.querySelectorAll("#bottomNav button");
  if(map[q.tab]!==undefined&&btns[map[q.tab]])btns[map[q.tab]].classList.add("funGlow");}
 checkAch();checkLevel();
}
/* surprise reward box sometimes */
function surprise(){
 if(!ensure()||document.getElementById("surpriseBox"))return;
 var b=document.createElement("button");b.id="surpriseBox";b.textContent="🎁";
 b.title=L("Surprise reward!","Surprise reward!","Surprise reward!");
 document.body.appendChild(b);beep(1320,.2);
 var kill=setTimeout(function(){b.remove();},20000);
 b.onclick=function(){clearTimeout(kill);b.remove();
  var amt=[1000,2500,5000,10000,25000][Math.floor(Math.random()*5)];
  S.balance+=amt;celebrate("🎁 "+L("Surprise Reward!","Surprise Reward!","Surprise Reward!"),
   L("Lucky box opened","Lucky box khullo","Lucky box khula"),amt);
  if(typeof renderAll==="function")renderAll(true);injectFun();};}
setInterval(function(){if(Math.random()<0.35)surprise();},90000);
setTimeout(surprise,45000);
var _ra2=window.renderAll;
window.renderAll=function(p){_ra2(p);setTimeout(injectFun,60);};
setInterval(injectFun,4000);
setTimeout(injectFun,800);
window.SHERU_FUN={inject:injectFun,surprise:surprise,celebrate:celebrate,quests:QUESTS};
})();
