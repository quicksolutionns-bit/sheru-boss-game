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

/* === CLEAN HOME: sudhu dorkari jinish, baki Menu > More panel e === */
(function(){
"use strict";
function lang(){return window.SHERU_GLOBAL?window.SHERU_GLOBAL.lang():"en";}
function L(en,bn,hi){var l=lang();return l==="en"?en:l==="hi"?hi:bn;}
function ensureMore(){
 var home=document.getElementById("panel-home");if(!home)return null;
 var more=document.getElementById("panel-more");
 if(!more){
  more=document.createElement("section");more.className="panel";more.id="panel-more";
  home.parentNode.insertBefore(more,home.nextSibling);
  var nav=document.querySelector(".tabs");
  if(nav&&!nav.querySelector('[data-tab="more"]')){
   var btn=document.createElement("button");btn.className="tab-btn";
   btn.setAttribute("data-tab","more");btn.textContent="🧩 More / Guide";
   btn.onclick=function(){
    document.querySelectorAll(".tab-btn").forEach(function(b){b.classList.remove("active");});
    document.querySelectorAll(".panel").forEach(function(p){p.classList.remove("active");});
    btn.classList.add("active");more.classList.add("active");cleanHome();
    window.scrollTo({top:0,behavior:"smooth"});};
   nav.appendChild(btn);
  }
 }
 var head=document.getElementById("moreHead");
 if(!head){head=document.createElement("div");head.id="moreHead";head.className="livebox";
  more.prepend(head);}
 var hh='<h3>🧩 '+L("More — Guide, Work, Calculator","More — Guide, Kaj, Calculator","More — Guide, Kaam, Calculator")+'</h3><p>'+
  L("Everything extra lives here, so Home stays clean.","Baki sob ekhane ache, tai Home clean thake.","Baaki sab yahan hai, isliye Home clean rehta hai.")+'</p>';
 if(head.innerHTML!==hh)head.innerHTML=hh;
 return more;
}
function moveToMore(node,more){
 if(!node||!more||node.parentNode===more)return;
 if(node.id){var old=more.querySelector("#"+CSS.escape(node.id));
  if(old&&old!==node)old.remove();}
 more.appendChild(node);
}
var cleaning=false;
function cleanHome(){
 if(cleaning)return;cleaning=true;
 try{
 var home=document.getElementById("panel-home");if(!home)return;
 var more=ensureMore();if(!more)return;
 /* hero: description bad, balance/level thakuk */
 var hero=home.querySelector(".home-hero");
 if(hero){var ps=hero.querySelectorAll("p");if(ps.length>1)ps[0].style.display="none";}
 /* stats: joma profit card bad (auto-collect hoy) */
 var stats=home.querySelector(".home-stats");
 if(stats){var hs=stats.querySelectorAll(".hstat");
  hs.forEach(function(h,i){h.style.display=i<4?"":"none";});}
 /* lomba section gula More e */
 ["guideCard","expenseCard","smallBizBox","sohojCard"].forEach(function(id){
  moveToMore(document.getElementById(id),more);});
 /* guide grid + tar heading */
 var grid=home.querySelector(".guide-grid");
 if(grid){var gh=grid.previousElementSibling;moveToMore(gh,more);moveToMore(grid,more);}
 /* calculator (next-goal calc-box ta home e thakbe, porer ta More e) */
 var calcs=home.querySelectorAll(".calc-box");
 calcs.forEach(function(c,i){if(i>0)moveToMore(c,more);});
 /* 7-diner guide mission + directory search */
 Array.prototype.slice.call(home.children).forEach(function(el){
  if(el.tagName==="H3")moveToMore(el,more);
 });
 Array.prototype.slice.call(home.querySelectorAll(".dir-item")).forEach(function(el){moveToMore(el,more);});
 moveToMore(document.getElementById("dirSearch"),more);
 moveToMore(document.getElementById("dirList"),more);
 /* Grow Path short: chart + reinvest + lomba description bad */
 var grow=document.getElementById("growCard");
 if(grow&&grow.parentNode!==home)home.appendChild(grow);
 if(grow){
  grow.classList.add("growShort");
  var gp=grow.querySelector("p");if(gp)gp.style.display="none";
  grow.querySelectorAll("h4").forEach(function(h){
   h.style.display="none";if(h.nextElementSibling)h.nextElementSibling.style.display="none";});
  var rb=grow.querySelector("#btnReinvest");if(rb)rb.style.display="none";
 }
 /* Quest short: story/challenge/spin/streak/achievement bad (hr er por sob) */
 var fun=document.getElementById("funCard");
 if(fun&&fun.parentNode!==home)home.appendChild(fun);
 if(fun){var hr=fun.querySelector("hr");
  if(hr){var n=hr;while(n){var nx=n.nextElementSibling;n.style.display="none";n=nx;}}}
 /* Quick Work / Shop / Menu button */
 var quick=document.getElementById("homeQuick");
 if(!quick){quick=document.createElement("div");quick.id="homeQuick";home.appendChild(quick);}
 var qh='<button id="hqWork">💪 '+L("Work — Earn Now","Kaj — Ekhn Income","Kaam — Abhi Income")+'</button>'+
  '<button id="hqShop">🛒 '+L("Shop","Dokan / Bazar","Dukaan")+'</button>'+
  '<button id="hqMenu">☰ '+L("All Sections","Sob Section","Saare Section")+'</button>';
 if(quick.innerHTML!==qh){quick.innerHTML=qh;
  quick.querySelector("#hqWork").onclick=function(){gotoMore("sohojCard");};
  quick.querySelector("#hqShop").onclick=function(){
   var b=document.querySelector('.tab-btn[data-tab="bazar"]');if(b)b.click();
   window.scrollTo({top:0,behavior:"smooth"});};
  quick.querySelector("#hqMenu").onclick=function(){
   var m=document.getElementById("btnMenu");if(m)m.click();};
 }
 /* order: hero > stats > quick > next goal > grow > quest */
 [hero,document.getElementById("realClock"),stats,quick,document.getElementById("bossStrip"),home.querySelector(".calc-box"),grow,fun].forEach(function(el){
  if(el&&el.parentNode===home)home.appendChild(el);});
 }finally{cleaning=false;}
}
function gotoMore(anchor){
 cleanHome();
 var b=document.querySelector('.tab-btn[data-tab="more"]');if(b)b.click();
 setTimeout(function(){var t=document.getElementById(anchor);
  if(t)t.scrollIntoView({behavior:"smooth"});},90);
}
/* bottom nav Work -> More panel er kaj section */
document.addEventListener("click",function(e){
 var b=e.target.closest?e.target.closest("#bottomNav button"):null;
 if(b&&b.dataset.i==="2"){e.preventDefault();e.stopPropagation();gotoMore("sohojCard");}
},true);
/* sohoj card stale hole refresh (kaj korar por render hole) */
var _ra3=window.renderAll;
window.renderAll=function(p){_ra3(p);setTimeout(function(){
 var more=document.getElementById("panel-more");
 var sohoj=document.getElementById("sohojCard");
 if(more&&more.classList.contains("active")&&sohoj&&typeof window.injectSohoj==="function"){
  sohoj.remove();window.injectSohoj();}
 cleanHome();},90);};
setInterval(cleanHome,900);
setTimeout(cleanHome,700);
window.SHERU_CLEAN_HOME={clean:cleanHome,gotoMore:gotoMore};
})();

/* === REAL-TIME CLOCK: 1 game day = 1 real hour, no skip === */
(function(){
"use strict";
var DAY_REAL_SEC=3600; /* 1 game din = 1 real ghonta */
try{window.DAY_SECONDS=DAY_REAL_SEC;}catch(e){}
function lang(){return window.SHERU_GLOBAL?window.SHERU_GLOBAL.lang():"en";}
function L(en,bn,hi){var l=lang();return l==="en"?en:l==="hi"?hi:bn;}
function todayStr(){var d=new Date();
 return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
/* skip bondho: manual nextDay call block */
var _ndReal=window.nextDay;
window.nextDay=function(manual){
 if(manual){if(typeof toast==="function")toast("⏰ "+L(
  "No skipping! 1 game day = 1 real hour. Income & building progress happen with real time.",
  "Skip hobe na! 1 game din = 1 real ghonta. Income/build real somoy onujayi hobe.",
  "Skip nahi hoga! 1 game din = 1 real ghanta. Income/build real time se hoga."));return;}
 return _ndReal(false);};
function removeSkip(){
 var b=document.getElementById("btnNextDay");if(b)b.remove();
 document.querySelectorAll("button").forEach(function(x){
  if(/Porer Din|Next Day|Agla Din/.test(x.textContent||"")&&x.id!=="btnNextDay")x.style.display="none";});
 /* purono text update */
 document.querySelectorAll(".sub,.section-note,p,small").forEach(function(el){
  if(el.children.length)return;var tx=el.textContent||"";
  if(/Proti 60 second|Every 60 seconds|Har 60 second/.test(tx))
   el.textContent="⏰ "+L("1 game day = 1 real hour · no skipping","1 game din = 1 real ghonta · skip nai","1 game din = 1 real ghanta · skip nahi");
  else if(/60 second/.test(tx))
   el.textContent=tx.replace(/\(60 second\)/g,"").replace(/60 second/g,L("1 real hour","1 real ghonta","1 real ghanta"));
 });
 /* build countdown e real minute */
 document.querySelectorAll(".build-queue .build-card, .build-card").forEach(function(el){
  el.querySelectorAll("p,small,div,span").forEach(function(n){
   if(n.children.length)return;var tx=n.textContent||"";
   var m=tx.match(/(\d+)\s*(din|day|days)\s*(baki|left)?/i);
   if(m&&!/min/.test(tx)&&/baki|left|countdown|cholche/i.test(tx))
    n.textContent=tx+" (~"+(parseInt(m[1],10)*60)+" min real)";
  });});
}
function clockCard(){
 var home=document.getElementById("panel-home");if(!home||typeof S==="undefined"||!S)return;
 var card=document.getElementById("realClock");
 if(!card){card=document.createElement("div");card.id="realClock";
  var hero=home.querySelector(".home-hero");
  if(hero)hero.after(card);else home.prepend(card);}
 var remain=Math.max(0,DAY_REAL_SEC-(typeof dayProgress!=="undefined"?dayProgress:0));
 var mm=Math.floor(remain/60),ss=Math.floor(remain%60);
 var now=new Date();
 var hh=String(now.getHours()).padStart(2,"0"),mi=String(now.getMinutes()).padStart(2,"0");
 var html='<span>🕐 <b>'+hh+":"+mi+'</b> · '+L("Game Day","Game Din","Game Din")+' <b>'+S.day+'</b></span>'+
  '<span>⏳ '+L("Next day in","Porer din","Agla din")+' <b>'+mm+"m "+String(ss).padStart(2,"0")+'s</b></span>'+
  '<span>💰 '+L("Income every real hour · offline income counts (max 7 days)","Proti real ghontay income · offline income o hobe (max 7 din)","Har real ghante income · offline income bhi (max 7 din)")+'</span>';
 if(card.innerHTML!==html)card.innerHTML=html;
}
function dailyReset(){
 if(typeof S==="undefined"||!S)return;
 var td=todayStr();
 if(S.realDate&&S.realDate!==td){
  S.workDay={day:S.day,done:{},count:0};
  S.spinDay=-1;S.adDay=-1;S.adCount=0;
  S.challengeClaimDay=-1;S.streakClaimDay=-1;
  S.loginStreak=(S.loginStreak||0)+1;
  if(typeof toast==="function")toast("📅 "+L("New real day! Daily tasks & spin reset. Streak: ",
   "Notun real din! Daily task & spin reset. Streak: ",
   "Naya real din! Daily task & spin reset. Streak: ")+S.loginStreak+" 🔥");
 }
 S.realDate=td;
}
var applying=false;
function applyElapsed(sec,offline){
 if(applying||typeof S==="undefined"||!S||sec<=0)return 0;
 var total=(S.dayProgressSec||0)+sec;
 var days=Math.floor(total/DAY_REAL_SEC);
 var capped=Math.min(days,7); /* offline max 7 din income */
 applying=true;
 var _toast=window.toast;window.toast=function(){};
 try{for(var i=0;i<capped;i++)_ndReal(false);}finally{window.toast=_toast;applying=false;}
 try{dayProgress=total-days*DAY_REAL_SEC;}catch(e){}
 S.dayProgressSec=total-days*DAY_REAL_SEC;
 if(capped>0){
  if(window.SHERU_GLOBAL&&window.SHERU_GLOBAL.autoCollect)window.SHERU_GLOBAL.autoCollect(false);
  if(typeof toast==="function")toast("⏰ "+(offline?L("While you were away: ","Tumi na thakay: ","Tum nahi the, tab: "):"")+
   "<b>"+capped+" "+L("game day(s) passed","game din gelo","game din gaye")+"</b> · "+
   L("income & building progress added","income & build progress jog holo","income & build progress jud gaya")+
   (days>7?" ("+L("max 7 days","max 7 din","max 7 din")+")":""));
  if(typeof renderAll==="function")renderAll(false);
 }
 return capped;
}
var lastTick=Date.now();
function tick(){
 removeSkip();dailyReset();
 if(typeof S==="undefined"||!S){lastTick=Date.now();return;}
 var now=Date.now();
 /* offline / ghum theke fera: lastRealTs theke hisab */
 if(!S.lastRealTs){S.lastRealTs=now;}
 var gap=(now-lastTick)/1000;
 if(gap>20){ /* tab bondho/ghume chilo — original interval choleni */
  applyElapsed(gap,true);
 }else if(!document.hidden){
  /* visible: original interval dayProgress baray; ekhane sudhu save kori */
  S.dayProgressSec=(typeof dayProgress!=="undefined"?dayProgress:0);
 }
 S.lastRealTs=now;lastTick=now;
 var bar=document.getElementById("dayBar");
 if(bar)bar.style.width=Math.min(100,(S.dayProgressSec||0)/DAY_REAL_SEC*100)+"%";
 clockCard();
}
/* prothom load: offline hisab */
setTimeout(function(){
 removeSkip();dailyReset();
 if(typeof S!=="undefined"&&S&&S.lastRealTs){
  var sec=(Date.now()-S.lastRealTs)/1000;
  if(sec>120)applyElapsed(sec,true);
 }
 if(typeof S!=="undefined"&&S)S.lastRealTs=Date.now();
 lastTick=Date.now();clockCard();
 if(window.SHERU_LIVE&&window.SHERU_LIVE.save)window.SHERU_LIVE.save();
},1800);
setInterval(tick,5000);
document.addEventListener("visibilitychange",function(){
 if(document.hidden){if(typeof S!=="undefined"&&S){S.lastRealTs=Date.now();
   S.dayProgressSec=(typeof dayProgress!=="undefined"?dayProgress:0);}
  if(window.SHERU_LIVE&&window.SHERU_LIVE.save)window.SHERU_LIVE.save();}
 else tick();});
window.SHERU_REALTIME={applyElapsed:applyElapsed,daySec:DAY_REAL_SEC,
 remain:function(){return Math.max(0,DAY_REAL_SEC-((typeof S!=="undefined"&&S&&S.dayProgressSec)||0));}};
})();

/* === CLEAN MENU v2: grouped categories + search + guide, home sudhu dorkari === */
(function(){
"use strict";
function lang(){return window.SHERU_GLOBAL?window.SHERU_GLOBAL.lang():"en";}
function L(en,bn,hi){var l=lang();return l==="en"?en:l==="hi"?hi:bn;}
/* category: [icon, en,bn,hi, [tabIds]] ; item desc en/bn/hi */
var CATS=[
 ["🦁","Boss Life","Boss Life","Boss Life",[
   ["bosslife","👑","Boss Life","Auction, entry, fame, palace","Auction, entry, fame, palace","Auction, entry, fame, palace"]]],
 ["💰","Income","Income","Income",[
   ["empire","🏭","Empire","Grow income big","Income boro koro","Income bada karo"],
   ["business","💼","Business","Open shop, earn profit","Dokan khule profit kamao","Dukaan kholke profit kamao"],
   ["building","🏢","Building","Rent income","Bhara theke income","Kiraye se income"],
   ["taka","📈","Money / Bank","Shares & bank loan","Share ar bank loan","Share aur bank loan"],
   ["refer","👫","Refer","Earn from friends","Bondhu theke income","Dosto se income"]]],
 ["🛒","Shop","Dokan / Bazar","Dukaan",[
   ["bazar","🛒","Shop","Buy food & things","Khabar ar jinish kino","Khana aur cheezein kharido"],
   ["bet","🎲","Bet","Coin flip & spin","Coin flip ar spin","Coin flip aur spin"],
   ["garage","🚗","Garage","Cars & tours","Gari ar tour","Car aur tour"]]],
 ["🏗️","Build","Banano","Banana",[
   ["sohor","🏙️","City","Roads, school, tax","Rasta, school, tax","Road, school, tax"],
   ["boss","👑","Boss Power","Guards & fights","Guard ar fight","Guard aur fight"],
   ["mission","🎯","Mission","Daily rewards","Daily reward","Daily reward"]]],
 ["👨‍👩‍👧","Family","Poribar","Parivar",[
   ["family","👨‍👩‍👧","Family","Family needs & food","Poribarer dorkar ar khabar","Parivar ki zaroorat aur khana"],
   ["khoroch","🧾","Expenses","Bills, loan, refer","Bill, loan, refer","Bill, loan, refer"],
   ["more","🧩","Guide / Work","Steps, work, calculator","Step, kaj, calculator","Step, kaam, calculator"]]],
 ["👤","Profile","Profile","Profile",[
   ["home","🏠","Home","Balance & next goal","Balance ar next goal","Balance aur next goal"],
   ["profile","👤","Profile","Your account","Tomar account","Tumhara account"],
   ["wallet","👛","Wallet","Withdraw prize","Prize withdraw","Prize withdraw"],
   ["rank","🏆","Rank","Top 10 prize","Top 10 prize","Top 10 prize"],
   ["sajao","🎨","Dress Sheru","Suit & glasses","Suit ar choshma","Suit aur chashma"],
   ["reel","🎬","Reel","Share cards","Share card","Share card"]]]
];
var BN_NAME={bosslife:"Boss Life",empire:"Empire",business:"Business",building:"Building",taka:"Taka / Bank",refer:"Refer",bazar:"Bazar",bet:"Bet",garage:"Garage",sohor:"Sohor",boss:"Boss Power",mission:"Mission",family:"Poribar",khoroch:"Khoroch",more:"Guide / Kaj",home:"Home",profile:"Profile",wallet:"Wallet",rank:"Rank",sajao:"Sheru Sajao",reel:"Reel"};
var HI_NAME={bosslife:"Boss Life",empire:"Empire",business:"Business",building:"Building",taka:"Paisa / Bank",refer:"Refer",bazar:"Dukaan",bet:"Bet",garage:"Garage",sohor:"Sheher",boss:"Boss Power",mission:"Mission",family:"Parivar",khoroch:"Kharcha",more:"Guide / Kaam",home:"Home",profile:"Profile",wallet:"Wallet",rank:"Rank",sajao:"Sheru Sajao",reel:"Reel"};
function gotoId(id){
 var b=document.querySelector('.tab-btn[data-tab="'+id+'"]');
 if(b)b.click();
 var d=document.getElementById("menuDrawer");if(d)d.classList.remove("open");
 window.scrollTo({top:0,behavior:"smooth"});
 document.querySelectorAll("#bottomNav button").forEach(function(x){
  x.classList.toggle("on",x.dataset.go===id);});
}
function buildDrawer(){
 var drawer=document.getElementById("menuDrawer");if(!drawer)return;
 var sheet=drawer.querySelector(".sheet");if(!sheet)return;
 var active=document.querySelector(".tab-btn.active");
 var activeId=active?active.getAttribute("data-tab"):"home";
 var html='<div class="menuHead"><h3>☰ '+L("All Sections","Sob Section","Saare Section")+'</h3>'+
  '<button id="menuClose" aria-label="Close">✕</button></div>'+
  '<input id="menuSearch" type="search" placeholder="🔍 '+
   L("Search: shop, income, family…","Khujo: dokan, income, poribar…","Khojo: dukaan, income, parivar…")+'">'+
  '<div class="menuGuide">'+
   '<button data-go2="more">1️⃣ 💪 '+L("Work","Kaj","Kaam")+'</button>'+
   '<button data-go2="bazar">2️⃣ 🛒 '+L("Shop","Dokan","Dukaan")+'</button>'+
   '<button data-go2="empire">3️⃣ 💰 '+L("Income","Income","Income")+'</button>'+
   '<button data-go2="sohor">4️⃣ 🏙️ '+L("City","Sohor","Sheher")+'</button></div>';
 var seen={};
 CATS.forEach(function(cat){
  var items=cat[4].filter(function(it){
   if(seen[it[0]])return false;seen[it[0]]=1;
   return !!document.querySelector('.tab-btn[data-tab="'+it[0]+'"]');});
  if(!items.length)return;
  html+='<div class="menuCat"><h4>'+cat[0]+" "+L(cat[1],cat[2],cat[3])+'</h4><div class="menuGrid2">';
  items.forEach(function(it){
   var name=lang()==="bn"?(BN_NAME[it[0]]||it[2]):lang()==="hi"?(HI_NAME[it[0]]||it[2]):it[2];
   var desc=L(it[3],it[4],it[5]);
   html+='<button data-go2="'+it[0]+'" class="'+(it[0]===activeId?"on":"")+
    '" data-search="'+(it[2]+" "+(BN_NAME[it[0]]||"")+" "+desc).toLowerCase()+'">'+
    '<span class="mi">'+it[1]+'</span><b>'+name+'</b><small>'+desc+'</small></button>';});
  html+='</div></div>';});
 html+='<p id="menuNone" style="display:none;text-align:center;font-weight:700">'+
  L("Nothing found. Try: shop / income","Kisu pawa gelo na. Lekho: dokan / income","Kuch nahi mila. Likho: dukaan / income")+'</p>';
 sheet.innerHTML=html;
 sheet.querySelectorAll("[data-go2]").forEach(function(b){
  b.onclick=function(){
   if(b.dataset.go2==="more"&&window.SHERU_CLEAN_HOME){
    drawer.classList.remove("open");window.SHERU_CLEAN_HOME.gotoMore("guideCard");}
   else gotoId(b.dataset.go2);};});
 var close=document.getElementById("menuClose");
 if(close)close.onclick=function(){drawer.classList.remove("open");};
 var search=document.getElementById("menuSearch");
 if(search)search.oninput=function(){
  var q=search.value.trim().toLowerCase(),any=false;
  sheet.querySelectorAll(".menuCat").forEach(function(catEl){
   var catAny=false;
   catEl.querySelectorAll("[data-go2]").forEach(function(b){
    var show=!q||b.dataset.search.indexOf(q)>-1;
    b.style.display=show?"":"none";if(show){catAny=true;any=true;}});
   catEl.style.display=catAny?"":"none";});
  var none=document.getElementById("menuNone");
  if(none)none.style.display=any?"none":"block";};
}
/* Menu button: grouped drawer khulbe (purono flat grid bad) */
var btn=document.getElementById("btnMenu");
if(btn)btn.onclick=function(){
 buildDrawer();
 document.getElementById("menuDrawer").classList.add("open");};
/* Home aro clean: Grow/Quest home theke More e (home = balance/level/clock/today/goal/3 action) */
function homeOnly(){
 var home=document.getElementById("panel-home");if(!home)return;
 var more=document.getElementById("panel-more");if(!more)return;
 ["growCard","funCard"].forEach(function(id){
  var el=document.getElementById(id);
  if(el&&el.parentNode!==more)more.appendChild(el);
  if(el){el.style.display="";el.querySelectorAll("hr").forEach(function(h){
   var n=h;while(n){var nx=n.nextElementSibling;n.style.display="";n=nx;}});}});
 /* duplicate/clutter: hero lomba description, joma profit stat lukano thakuk */
 var hero=home.querySelector(".home-hero");
 if(hero){var ps=hero.querySelectorAll("p");
  ps.forEach(function(p,i){if(i===0)p.style.display="none";});}
 var stats=home.querySelector(".home-stats");
 if(stats)stats.querySelectorAll(".hstat").forEach(function(h,i){
  h.style.display=i<4?"":"none";});
}
setInterval(homeOnly,900);setTimeout(homeOnly,800);
window.SHERU_MENU2={open:function(){buildDrawer();
 document.getElementById("menuDrawer").classList.add("open");},build:buildDrawer};
})();

/* === BOSS LIFE: auction / boss entry / bodyguard / palace+garage / helicopter / family drama / fame-respect ===
   White-lion boss fantasy, kintu hard economy: sob kichur dam ache, fame diye sponsor income bare,
   respect diye rival voy pay. State: S.bossLife (cloud save e state JSON er sathei jay). */
(function(){
"use strict";
function lang(){return window.SHERU_GLOBAL?window.SHERU_GLOBAL.lang():"en";}
function L(en,bn,hi){var l=lang();return l==="en"?en:l==="hi"?hi:bn;}
function pick(a){var l=lang();return l==="en"?a[0]:l==="hi"?a[2]:a[1];}
function cnt(o){var t=0;for(var k in (o||{}))t+=o[k]||0;return t;}
function lvl(){return typeof levelInfo==="function"?levelInfo(S.xp).level:1;}
function clamp100(n){return Math.max(0,Math.min(100,Math.round(n)));}

var RIVALS=[["🐯 Tiger Tanvir"],["🐺 Wolf Wasim"],["🦏 Rhino Rony"],["🐘 Elephant Emran"],["🦊 Fox Faruk"]];
/* lot: base dam hard economy onujayi; minLevel = kon level theke auction e asbe */
var LOTS=[
 {id:"chain",icon:"⛓️🕶️",min:1,base:60000,fame:4,respect:2,xp:6,look:{chain:"#f2b705",glasses:"#141414"},
  name:["Gold Chain + Sunglasses","Gold Chain + Sunglass","Gold Chain + Sunglasses"],
  desc:["The viral boss look. Auction hall goes quiet.","Viral boss look. Auction hall chup hoye jay.","Viral boss look. Auction hall chup ho jata hai."]},
 {id:"suit",icon:"🤍👔",min:1,base:150000,fame:6,respect:3,xp:8,look:{suit:"#ffffff",chain:"#f2b705"},
  name:["White & Gold Boss Suit","Sada-Sonali Boss Suit","Safed-Sunehra Boss Suit"],
  desc:["White suit, gold trim — calm lion entry.","Sada suit, sonali kaj — shanto singho entry.","Safed suit, sunehri kaam — shaant sher entry."]},
 {id:"vcar",icon:"🚗",min:2,base:800000,fame:8,respect:3,xp:12,carId:"sedan",
  name:["Vintage Boss Car","Purono Din er Boss Gari","Purani Boss Car"],
  desc:["Goes straight into your Garage collection.","Sorasori Garage collection e jabe.","Seedha Garage collection me jayegi."]},
 {id:"plot",icon:"🏞️",min:3,base:5000000,fame:10,respect:5,xp:16,
  name:["City Centre Plot","Sohor er Majhe Plot","Sheher ke Beech Plot"],
  desc:["Everyone wanted this land. Sheru bids calmly.","Sobai ei jomi chaise. Sheru shanto vabe bid kore.","Sabko yeh zameen chahiye thi. Sheru shaanti se bid karta hai."]},
 {id:"statue",icon:"🦁🗿",min:4,base:20000000,fame:14,respect:7,xp:22,
  name:["Golden Lion Statue","Sonali Singho Murti","Sunehri Sher Murti"],
  desc:["For the palace gate. Rivals bid in trillions, Sheru smiles.","Palace gate er jonno. Rival ra trillion bole, Sheru hase.","Palace gate ke liye. Rival trillion bolte hain, Sheru muskurata hai."]},
 {id:"supercar",icon:"🏎️",min:5,base:300000000,fame:18,respect:8,xp:30,carId:"sports",
  name:["Limited Supercar","Limited Supercar","Limited Supercar"],
  desc:["One of one. Garage goal gets closer.","Matro ekta ache. Garage goal kache asbe.","Sirf ek hai. Garage goal paas aayega."]},
 {id:"jet",icon:"🛩️",min:6,base:2000000000,fame:24,respect:10,xp:40,
  name:["Private Jet","Private Jet","Private Jet"],
  desc:["Ticket late? Sheru flies his own jet.","Ticket late? Sheru nijer jet e ure.","Ticket late? Sheru apne jet se udta hai."]},
 {id:"airportshare",icon:"✈️",min:7,base:10000000000,fame:30,respect:14,xp:55,palaceId:"airport",
  name:["Airport Ownership Share","Airport Malikana Share","Airport Malikana Share"],
  desc:["The flight was late — so Sheru bought the airport.","Flight late chilo — tai Sheru airport tai kine nilo.","Flight late thi — isliye Sheru ne airport hi kharid liya."]}
];
var GUARD_TEAM=[
 {id:"driver",icon:"🚘💪",price:200000,salary:800,power:8,max:2,respect:2,
  name:["Driver + Guard","Driver + Guard","Driver + Guard"],
  desc:["Drives the car, guards the boss.","Gari chalabe, boss ke pahara dibe.","Gaadi chalayega, boss ki hifazat karega."]},
 {id:"squad",icon:"🕶️🕶️",price:1500000,salary:4000,power:30,max:3,respect:4,
  name:["4-Man Guard Squad","4 Joner Guard Squad","4 Aadmi Guard Squad"],
  desc:["Black suit, sunglasses, full convoy look.","Kalo suit, sunglass, full convoy look.","Kala suit, sunglasses, full convoy look."]},
 {id:"white",icon:"🤍🛡️",price:10000000,salary:20000,power:80,max:2,respect:7,
  name:["White Suit Security","Sada Suit Security","Safed Suit Security"],
  desc:["Matches Sheru's white & gold entry.","Sheru r sada-sonali entry r sathe mile.","Sheru ki safed-sunehri entry se match karta hai."]},
 {id:"elite",icon:"🦁👑",price:100000000,salary:150000,power:220,max:1,respect:12,
  name:["Lion Guard Elite","Lion Guard Elite","Lion Guard Elite"],
  desc:["The final wall. Rivals step back.","Shesh deyal. Rival ra pichiye jay.","Aakhri deewar. Rival peeche hat jate hain."]}
];
var PALACES=[
 {id:"flat",icon:"🏠",price:2500000,rent:3000,fame:5,respect:2,
  name:["Boss Flat","Boss Flat","Boss Flat"],desc:["First own home. Family sleeps in peace.","Prothom nijer bari. Poribar shanti te ghumay.","Pehla apna ghar. Parivar chain se sota hai."]},
 {id:"house",icon:"🏡",price:20000000,rent:20000,fame:9,respect:4,
  name:["Garden House","Bagan Bari","Bagh Wala Ghar"],desc:["Big gate, big garden, guard room.","Boro gate, boro bagan, guard room.","Bada gate, bada bagh, guard room."]},
 {id:"palace",icon:"🏰",price:250000000,rent:200000,fame:16,respect:8,
  name:["Sheru Palace","Sheru Palace","Sheru Palace"],desc:["Golden lion at the gate. City talks about it.","Gate e sonali singho. Sohor jure kotha.","Gate par sunehra sher. Sheher me charcha."]},
 {id:"tower",icon:"🌆",price:3000000000,rent:1800000,fame:22,respect:11,
  name:["Sheru Sky Tower","Sheru Sky Tower","Sheru Sky Tower"],desc:["Top floor is Sheru's. The city looks small.","Uporer floor Sheru r. Sohor choto lage.","Upar ki manzil Sheru ki. Sheher chhota lagta hai."]},
 {id:"airport",icon:"✈️",price:15000000000,rent:8000000,fame:30,respect:15,
  name:["Sheru International Airport","Sheru International Airport","Sheru International Airport"],
  desc:["Ticket late hole airport tai nijer. Final goal!","Ticket late hole airport tai nijer. Final goal!","Ticket late ho to airport hi apna. Final goal!"]}
];
var GARAGE_GOALS=[1,3,5,8];
var HELI=[
 {id:"small",icon:"🚁💸",cost:500000,fame:6,happy:3,name:["Small Money Throw","Choto Taka Ura","Chhota Paisa Udana"]},
 {id:"big",icon:"🚁💰",cost:5000000,fame:12,happy:6,name:["Big Money Rain","Boro Taka Brishti","Badi Paisa Baarish"]},
 {id:"mega",icon:"🚁👑",cost:50000000,fame:22,happy:10,name:["Legend Money Storm","Legend Taka Jhor","Legend Paisa Toofan"]}
];
/* Boss Entry scene: protidin ekta, dialogue choice diye fame/respect */
var ENTRIES=[
 {icon:"🦁🕶️",title:["Auction Hall Entry","Auction Hall Entry","Auction Hall Entry"],
  scene:["Rival shouts: 'Trillions! Gop gop dollars!' Sheru walks in, white suit, gold chain, calm smile.",
         "Rival chillay: 'Trillion! Gop gop dollars!' Sheru sada suit, gold chain pore shanto hese dhuke.",
         "Rival chillata hai: 'Trillion! Gop gop dollars!' Sheru safed suit, gold chain me shaant muskurakar aata hai."],
  choices:[
   {cost:0,fame:2,respect:4,line:["😌 'Shanti. Dam bollei hobe.' (Calm reply)","😌 'Shanti. Dam bollei hobe.'","😌 'Shaanti. Daam bolne se hoga.'"]},
   {cost:50000,fame:6,respect:2,line:["🤍 White suit + gold chain entry show","🤍 Sada suit + gold chain entry show","🤍 Safed suit + gold chain entry show"]},
   {cost:300000,fame:10,respect:3,line:["🚗 Supercar convoy with guard squad","🚗 Guard squad shoho supercar convoy","🚗 Guard squad ke saath supercar convoy"]}]},
 {icon:"✈️🦁",title:["Airport Entry","Airport Entry","Airport Entry"],
  scene:["Flight is late. Staff says sorry. Sheru looks at the airport and smiles calmly.",
         "Flight late. Staff sorry bole. Sheru airport er dike takiye shanto hase.",
         "Flight late hai. Staff sorry bolta hai. Sheru airport dekhkar shaant muskurata hai."],
  choices:[
   {cost:0,fame:1,respect:5,line:["😌 'Thik ache, cha khao.' (Wait calmly)","😌 'Thik ache, cha khao.'","😌 'Thik hai, chai piyo.'"]},
   {cost:200000,fame:7,respect:2,line:["🥂 VIP lounge + full guard entry","🥂 VIP lounge + full guard entry","🥂 VIP lounge + full guard entry"]},
   {cost:15000000000,fame:30,respect:15,palaceId:"airport",minLvl:6,
    line:["👑 'Ticket late? Airport tai kine nao!'","👑 'Ticket late? Airport tai kine nao!'","👑 'Ticket late? Airport hi kharid lo!'"]}]},
 {icon:"🏰🦁",title:["Palace Gate Entry","Palace Gate Entry","Palace Gate Entry"],
  scene:["Crowd at the gate. A rival taunts: 'Show your power, Sheru!'",
         "Gate e bhir. Rival bole: 'Power dekhao, Sheru!'",
         "Gate par bheed. Rival bolta hai: 'Power dikhao, Sheru!'"],
  choices:[
   {cost:0,fame:2,respect:5,line:["😌 'Power dekhano lage na, bujha jay.'","😌 'Power dekhano lage na, bujha jay.'","😌 'Power dikhana nahi padta, samajh aata hai.'"]},
   {cost:100000,fame:7,respect:3,line:["🕶️ Guard squad salute entry","🕶️ Guard squad salute entry","🕶️ Guard squad salute entry"]},
   {cost:1000000,fame:13,respect:4,line:["🚁 Helicopter landing at the palace","🚁 Palace e helicopter landing","🚁 Palace me helicopter landing"]}]},
 {icon:"👨‍👩‍👧🦁",title:["Family Function Entry","Poribarer Onushthan Entry","Parivar Function Entry"],
  scene:["Relatives whisper: 'Sheru ki ekhn boro boss?' Sheru enters with family, calm and kind.",
         "Attiyo ra bole: 'Sheru ki ekhn boro boss?' Sheru poribar niye shanto vabe dhuke.",
         "Rishtedaar bolte hain: 'Sheru ab bada boss hai?' Sheru parivar ke saath shaant aata hai."],
  choices:[
   {cost:0,fame:1,respect:5,happy:3,line:["😌 Sobar sathe boshe cha khao","😌 Sobar sathe boshe cha khao","😌 Sabke saath baithkar chai piyo"]},
   {cost:80000,fame:5,respect:3,happy:5,line:["🎁 Sob attiyo ke gift dao","🎁 Sob attiyo ke gift dao","🎁 Sab rishtedaaron ko gift do"]},
   {cost:500000,fame:11,respect:4,happy:8,line:["🚗 Family convoy + boro onushthan","🚗 Family convoy + boro onushthan","🚗 Family convoy + bada function"]}]}
];
/* Family drama: protidin ekta, taka vs poribarer khushi */
var DRAMAS=[
 {icon:"💊",title:["Mother's Medicine","Ma er Osudh","Maa ki Dawai"],base:30000,
  scene:["Mother needs medicine this week. Family is watching what Sheru does.",
         "Ma er osudh lagbe ei soptahe. Poribar dekhtese Sheru ki kore.",
         "Maa ko is hafte dawai chahiye. Parivar dekh raha hai Sheru kya karta hai."]},
 {icon:"🛍️",title:["Wife's Shopping","Bou er Shopping","Biwi ki Shopping"],base:60000,
  scene:["Bou wants a new saree for the family function. She asks softly, not loudly.",
         "Bou poribarer onushthan er jonno notun sari chay. Aste kore bole, chilliye na.",
         "Biwi parivar function ke liye nayi saree chahti hai. Dheere se bolti hai."]},
 {icon:"🎒",title:["Child's School Fee","Bacchar School Fee","Bacche ki School Fee"],base:50000,
  scene:["School fee deadline is near. Baccha says: 'Baba, ami boro hobo tomar moto.'",
         "School fee er deadline kache. Baccha bole: 'Baba, ami tomar moto boro hobo.'",
         "School fee ki deadline paas hai. Baccha bolta hai: 'Baba, main tumhari tarah bada hunga.'"]},
 {icon:"🤲",title:["Relative Asks for Help","Attiyo Sahajjo Chay","Rishtedaar Madad Mangta Hai"],base:100000,
  scene:["A poor relative asks for help. Giving builds respect, refusing saves money.",
         "Gorib attiyo sahajjo chay. Dile somman bare, na dile taka bache.",
         "Gareeb rishtedaar madad mangta hai. Dene se izzat badhti hai, na dene se paisa bachta hai."]},
 {icon:"🏖️",title:["Family Tour Demand","Poribarer Tour Dabi","Parivar Tour ki Maang"],base:150000,
  scene:["Family wants one tour together. Sheru is busy with empire — but family first?",
         "Poribar ekta tour chay ekshathe. Sheru empire niye busy — kintu poribar age?",
         "Parivar ek saath tour chahta hai. Sheru empire me busy hai — lekin parivar pehle?"]}
];

function ensure(){
 if(typeof S==="undefined"||!S)return null;
 if(!S.bossLife)S.bossLife={};
 var b=S.bossLife;
 if(b.fame===undefined)b.fame=0;
 if(b.respect===undefined)b.respect=0;
 b.won=b.won||{};b.team=b.team||{};b.palaces=b.palaces||{};b.garageClaimed=b.garageClaimed||{};
 b.log=b.log||[];
 if(b.lastDaySeen===undefined)b.lastDaySeen=S.day||1;
 /* notun din: fame ektu kome (active thakte hobe), team salary na dile respect kome */
 if((S.day||1)>b.lastDaySeen){
  var diff=(S.day||1)-b.lastDaySeen;
  if(b.fame>0)b.fame=Math.max(0,b.fame-diff);
  if(teamCount()>0&&b.payDay!==undefined&&b.payDay<b.lastDaySeen&&b.salaryWarnDay!==b.lastDaySeen){
   b.respect=Math.max(0,b.respect-2);b.salaryWarnDay=b.lastDaySeen;
   pushLog(L("😕 Guard team salary was not paid — respect -2","😕 Guard team er salary dewa hoy nai — respect -2","😕 Guard team ki salary nahi di — respect -2"));}
  b.lastDaySeen=S.day||1;
 }
 /* ajker auction lot */
 if(!b.auction||b.auction.day!==(S.day||1)){
  var pool=LOTS.filter(function(x){return x.min<=lvl()+1;});
  var lot=pool[((S.day||1)-1)%pool.length];
  b.auction={day:S.day||1,lotId:lot.id,bid:0,leader:"none",round:0,status:"open",gop:false,
   rival:RIVALS[((S.day||1)-1)%RIVALS.length][0],
   rivalMax:Math.round(lot.base*(1.3+Math.random()*1.1)),log:[]};
 }
 return b;
}
function pushLog(m){var b=S.bossLife;if(!b)return;b.log.unshift(m);b.log=b.log.slice(0,6);
 if(S.news){S.news.unshift(m.replace(/<[^>]+>/g,""));S.news=S.news.slice(0,8);}}
function teamCount(){return S&&S.bossLife?cnt(S.bossLife.team):0;}
function teamPower(){var p=0;if(!S||!S.bossLife)return 0;
 GUARD_TEAM.forEach(function(g){p+=(S.bossLife.team[g.id]||0)*g.power;});
 if(S.guards)for(var k in S.guards)p+=(S.guards[k]||0)*10;
 return p;}
function teamSalary(){var s=0;if(!S||!S.bossLife)return 0;
 GUARD_TEAM.forEach(function(g){s+=(S.bossLife.team[g.id]||0)*g.salary;});return s;}
function palaceRent(){var r=0;if(!S||!S.bossLife)return 0;
 PALACES.forEach(function(p){if(S.bossLife.palaces[p.id])r+=p.rent;});return r;}
function collectionCount(){if(!S||!S.bossLife)return 0;
 return cnt(S.bossLife.won)+cnt(S.bossLife.palaces)+cnt(S.cars);}
function sponsorAmt(){var b=S.bossLife;
 return Math.round((b.fame*120+b.respect*80)*lvl()+palaceRent());}
function fameTier(f){
 if(f>=80)return L("👑 Lion Legend","👑 Singho Legend","👑 Sher Legend");
 if(f>=55)return L("🌟 City Star","🌟 Sohor er Star","🌟 Sheher ka Star");
 if(f>=35)return L("🦁 Big Boss","🦁 Boro Boss","🦁 Bada Boss");
 if(f>=15)return L("🕶️ Area Name","🕶️ Elakar Nam","🕶️ Ilaake ka Naam");
 return L("☕ Rising Sheru","☕ Uthti Sheru","☕ Ubharta Sheru");}
function addFame(f,r){var b=S.bossLife;b.fame=clamp100(b.fame+(f||0));b.respect=clamp100(b.respect+(r||0));}
function payCost(cost){
 if(cost<=0)return true;
 if(S.balance<cost){if(typeof toast==="function")toast("😢 "+L("Not enough money, Boss! Need ","Taka kom, Boss! Lagbe ","Paise kam, Boss! Chahiye ")+fmt(cost));return false;}
 spend(cost);return true;}
function after(){if(typeof renderAll==="function")renderAll(true);render();}
function lotById(id){return LOTS.filter(function(x){return x.id===id;})[0];}

/* ---------- Auction ---------- */
function bid(amount,gop){
 var b=ensure();if(!b)return;var a=b.auction,lot=lotById(a.lotId);
 if(a.status!=="open")return;
 amount=Math.round(amount);
 if(amount<=a.bid)amount=a.bid+Math.max(1000,Math.round(lot.base*0.1));
 if(S.balance<amount){toast("😢 "+L("Bid is more than your balance: ","Bid balance er cheye beshi: ","Bid balance se zyada hai: ")+fmt(amount));return;}
 a.bid=amount;a.leader="you";a.round++;if(gop)a.gop=true;
 a.log.unshift("🦁 Sheru: "+(gop?"'Gop gop dollars!' ":"")+fmt(amount));
 /* rival response: dam rivalMax par hole ba guard voy pele rival sore jay */
 var intimidation=Math.min(0.25,teamPower()/800);
 var fold=amount>=a.rivalMax||Math.random()<0.18+intimidation+(amount>lot.base*1.6?0.25:0);
 if(fold){a.status="won-pending";
  a.log.unshift(a.rival+" 😱 "+L("steps back! Sheru wins the bidding.","pichiye gelo! Sheru bid jite gelo.","peeche hat gaya! Sheru bid jeet gaya."));
 }else{
  var raise=Math.max(1000,Math.round(amount*(0.1+Math.random()*0.12)));
  a.bid=amount+raise;a.leader="rival";
  a.log.unshift(a.rival+": "+fmt(a.bid)+" 😤");
 }
 if(typeof sndCoin==="function")sndCoin();
 after();
}
function claimWin(){
 var b=ensure();if(!b)return;var a=b.auction,lot=lotById(a.lotId);
 if(a.status!=="won-pending")return;
 if(!payCost(a.bid))return;
 a.status="won";b.won[lot.id]=(b.won[lot.id]||0)+1;
 addFame(lot.fame,lot.respect+(a.gop?3:0));
 if(lot.look&&S.look)for(var k in lot.look)S.look[k]=lot.look[k];
 if(lot.carId){S.cars=S.cars||{};S.cars[lot.carId]=(S.cars[lot.carId]||0)+1;}
 if(lot.palaceId)b.palaces[lot.palaceId]=1;
 if(typeof addXp==="function")addXp(lot.xp);
 if(typeof confetti==="function")confetti(90);
 if(typeof sndWin==="function")sndWin();
 pushLog("🏆 "+L("Auction won: ","Auction jita: ","Auction jeeta: ")+lot.icon+" "+pick(lot.name)+" · "+fmt(a.bid));
 toast("🏆 "+lot.icon+" <b>"+pick(lot.name)+"</b> "+L("is yours! Fame +","tomar! Fame +","tumhara! Fame +")+lot.fame);
 after();
}
function walkAway(){
 var b=ensure();if(!b)return;var a=b.auction;
 if(a.status!=="open")return;
 a.status="walked";addFame(0,1);
 a.log.unshift("😌 "+L("Sheru walks away calmly. Respect +1","Sheru shanto vabe chole gelo. Respect +1","Sheru shaanti se chala gaya. Respect +1"));
 after();
}

/* ---------- Entry / Drama / Heli / Team / Palace ---------- */
function doEntry(i){
 var b=ensure();if(!b||b.entryDay===S.day)return;
 var scene=ENTRIES[((S.day||1)-1)%ENTRIES.length],c=scene.choices[i];
 if(c.minLvl&&lvl()<c.minLvl){toast("🔒 Level "+c.minLvl+" "+L("needed","lagbe","chahiye"));return;}
 if(c.palaceId&&b.palaces[c.palaceId]){toast("✈️ "+L("Airport already yours!","Airport age thekei tomar!","Airport pehle se tumhara hai!"));return;}
 var cost=c.cost>=1000000000?c.cost:Math.round(c.cost*(0.6+lvl()*0.4));
 if(!payCost(cost))return;
 b.entryDay=S.day;
 var guardBonus=teamCount()>0&&cost>0?2:0;
 addFame(c.fame+guardBonus,c.respect);
 if(c.happy&&typeof addHappy==="function")addHappy(c.happy);
 if(c.palaceId)b.palaces[c.palaceId]=1;
 if(cost>=300000&&typeof confetti==="function")confetti(80);
 pushLog(scene.icon+" "+pick(c.line)+" · Fame +"+(c.fame+guardBonus));
 toast(scene.icon+" <b>"+L("Boss Entry done!","Boss Entry sesh!","Boss Entry ho gaya!")+"</b> Fame +"+(c.fame+guardBonus)+" · Respect +"+c.respect);
 after();
}
function doDrama(kind){
 var b=ensure();if(!b||b.dramaDay===S.day)return;
 var d=DRAMAS[((S.day||1)-1)%DRAMAS.length];
 var full=Math.round(d.base*(0.6+lvl()*0.5));
 var cost=kind==="full"?full:kind==="half"?Math.round(full/2):0;
 if(!payCost(cost))return;
 b.dramaDay=S.day;
 if(kind==="full"){addFame(2,4);if(S.familyHappy!==undefined)S.familyHappy=clamp100(S.familyHappy+8);
  if(typeof addHappy==="function")addHappy(4);}
 else if(kind==="half"){addFame(1,2);if(S.familyHappy!==undefined)S.familyHappy=clamp100(S.familyHappy+3);
  if(typeof addHappy==="function")addHappy(1);}
 else{addFame(0,-2);if(S.familyHappy!==undefined)S.familyHappy=clamp100(S.familyHappy-7);
  if(typeof addHappy==="function")addHappy(-3);}
 pushLog(d.icon+" "+pick(d.title)+" — "+(kind==="refuse"?L("postponed, family sad 😢","pichiye gelo, poribar dukkho pelo 😢","taal diya, parivar dukhi 😢")
   :L("family happy ❤️","poribar khushi ❤️","parivar khush ❤️")+" · "+fmt(cost)));
 toast(d.icon+" <b>"+pick(d.title)+"</b> — "+(kind==="refuse"
   ?L("Money saved, but family is sad.","Taka bachlo, kintu poribar dukkho pelo.","Paisa bacha, lekin parivar dukhi hai.")
   :L("Family is happy, Boss! ❤️","Poribar khushi, Boss! ❤️","Parivar khush hai, Boss! ❤️")));
 after();
}
function doHeli(id){
 var b=ensure();if(!b||b.heliDay===S.day)return;
 var h=HELI.filter(function(x){return x.id===id;})[0];if(!h)return;
 if(!payCost(h.cost))return;
 b.heliDay=S.day;b.heliCount=(b.heliCount||0)+1;
 addFame(h.fame,2);if(typeof addHappy==="function")addHappy(h.happy);
 if(typeof confetti==="function")confetti(120);
 var rain=document.createElement("div");rain.className="moneyRain";
 rain.innerHTML="💸💵💸💵💸💵💸💵💸💵";document.body.appendChild(rain);
 setTimeout(function(){rain.remove();},3200);
 pushLog("🚁💸 "+pick(h.name)+" · "+fmt(h.cost)+" · Fame +"+h.fame);
 toast("🚁💸 <b>"+pick(h.name)+"</b>! "+L("Whole city saw it. Fame +","Puro sohor dekhlo. Fame +","Poora sheher ne dekha. Fame +")+h.fame);
 after();
}
function hireGuard(id){
 var b=ensure();if(!b)return;
 var g=GUARD_TEAM.filter(function(x){return x.id===id;})[0];if(!g)return;
 if((b.team[id]||0)>=g.max){toast("🛡️ "+L("Team full for this tier","Ei tier e team full","Is tier me team full hai"));return;}
 if(!payCost(g.price))return;
 b.team[id]=(b.team[id]||0)+1;addFame(2,g.respect);
 if(typeof addXp==="function")addXp(8);
 pushLog(g.icon+" "+pick(g.name)+" "+L("joined the team","team e jog dilo","team me shamil hua"));
 toast(g.icon+" <b>"+pick(g.name)+"</b> "+L("joined! Daily salary ","jog dilo! Daily salary ","shamil hua! Daily salary ")+fmt(teamSalary()));
 after();
}
function paySalary(){
 var b=ensure();if(!b||b.payDay===S.day||teamCount()===0)return;
 if(!payCost(teamSalary()))return;
 b.payDay=S.day;addFame(0,2);
 toast("🛡️ "+L("Guard team salary paid. Respect +2","Guard team er salary dewa hoise. Respect +2","Guard team ki salary di gayi. Respect +2"));
 after();
}
function buyPalace(id){
 var b=ensure();if(!b)return;
 var p=PALACES.filter(function(x){return x.id===id;})[0];if(!p||b.palaces[id])return;
 if(!payCost(p.price))return;
 b.palaces[id]=1;addFame(p.fame,p.respect);
 if(typeof addXp==="function")addXp(20);
 if(typeof confetti==="function")confetti(100);
 pushLog(p.icon+" "+pick(p.name)+" "+L("bought! Daily rent ","kena hoise! Daily bhara ","kharida! Daily kiraya ")+fmt(p.rent));
 toast(p.icon+" <b>"+pick(p.name)+"</b> "+L("is yours, Boss!","tomar, Boss!","tumhara hai, Boss!"));
 after();
}
function claimSponsor(){
 var b=ensure();if(!b||b.sponsorDay===S.day)return;
 var amt=sponsorAmt();
 if(amt<=0){toast("🌟 "+L("Fame barale sponsor taka asbe. Auction/entry/helicopter koro!","Fame barale sponsor taka asbe. Auction/entry/helicopter koro!","Fame badhao, sponsor paisa aayega. Auction/entry/helicopter karo!"));return;}
 b.sponsorDay=S.day;earn(amt);
 if(typeof sndCoin==="function")sndCoin();
 toast("🌟 "+L("Sponsor + palace rent: ","Sponsor + palace bhara: ","Sponsor + palace kiraya: ")+"<b>"+fmt(amt)+"</b>");
 after();
}
function claimGarage(goal){
 var b=ensure();if(!b||b.garageClaimed[goal])return;
 if(cnt(S.cars)<goal)return;
 b.garageClaimed[goal]=1;addFame(goal*2,goal);
 if(typeof confetti==="function")confetti(70);
 toast("🚗 "+L("Garage goal done: ","Garage goal sesh: ","Garage goal khatam: ")+goal+" "+L("cars! Fame +","gari! Fame +","car! Fame +")+(goal*2));
 after();
}

/* ---------- UI ---------- */
function meter(label,val,icon){
 return '<div class="blMeter"><span>'+icon+" "+label+' <b>'+val+'/100</b></span>'+
  '<div class="blBar"><i style="width:'+val+'%"></i></div></div>';}
function card(title,body){return '<div class="blCard"><h3>'+title+'</h3>'+body+'</div>';}
function btn(attrs,label,cls,dis){return '<button class="blBtn '+(cls||"")+'" '+attrs+(dis?" disabled":"")+'>'+label+'</button>';}

function render(){
 var b=ensure();if(!b)return;
 renderStrip(b);
 var panel=document.getElementById("panel-bosslife");if(!panel)return;
 var a=b.auction,lot=lotById(a.lotId);
 var entry=ENTRIES[((S.day||1)-1)%ENTRIES.length];
 var drama=DRAMAS[((S.day||1)-1)%DRAMAS.length];
 var dramaFull=Math.round(drama.base*(0.6+lvl()*0.5));
 var html='<div class="blHero"><div class="blLion">🦁<span>🕶️⛓️</span></div>'+
  '<h2>👑 '+L("Boss Life","Boss Life","Boss Life")+'</h2>'+
  '<p>'+L("White suit, gold chain, calm lion. Win auctions, make entries, grow fame — fame brings sponsor income.",
          "Sada suit, gold chain, shanto singho. Auction jito, entry dao, fame barao — fame diye sponsor income asbe.",
          "Safed suit, gold chain, shaant sher. Auction jeeto, entry do, fame badhao — fame se sponsor income aayega.")+'</p>'+
  '<p class="blTier">'+fameTier(b.fame)+' · Level '+lvl()+' · 💰 '+fmt(S.balance)+'</p>'+
  meter(L("Fame","Fame","Fame"),b.fame,"🌟")+meter(L("Respect","Somman","Izzat"),b.respect,"🙏")+
  '<p class="blSmall">'+L("Fame drops -1 every day — stay active. Respect makes rivals fear you at auction.",
    "Fame protidin -1 kome — active thako. Respect diye rival auction e voy pay.",
    "Fame har din -1 kam hota hai — active raho. Izzat se rival auction me darta hai.")+'</p>'+
  btn('data-bl="sponsor"',b.sponsorDay===S.day
    ?"✅ "+L("Sponsor claimed today","Ajker sponsor newa hoise","Aaj ka sponsor le liya")
    :"🌟 "+L("Claim Sponsor + Palace Rent: ","Sponsor + Palace Bhara Nao: ","Sponsor + Palace Kiraya Lo: ")+fmt(sponsorAmt()),
    "gold",b.sponsorDay===S.day)+
  '<p class="blSmall">'+L("Formula: (Fame×120 + Respect×80) × Level + palace rent. Once a day.",
    "Hisab: (Fame×120 + Respect×80) × Level + palace bhara. Protidin ekbar.",
    "Hisab: (Fame×120 + Respect×80) × Level + palace kiraya. Har din ek baar.")+'</p></div>';

 /* Auction */
 var auc='<p class="blLot">'+lot.icon+' <b>'+pick(lot.name)+'</b></p><p>'+pick(lot.desc)+'</p>'+
  '<p>'+L("Start dam","Start dam","Shuru daam")+': <b>'+fmt(lot.base)+'</b> · '+L("Win hole Fame +","Jitle Fame +","Jeetne par Fame +")+lot.fame+
  ' · Respect +'+lot.respect+'</p>'+
  '<p>'+L("Rival","Rival","Rival")+': <b>'+a.rival+'</b> · '+
  (a.bid?L("Ekhn bid","Ekhn bid","Abhi bid")+': <b>'+fmt(a.bid)+'</b> ('+(a.leader==="you"?"🦁 Sheru":a.rival)+')'
        :L("Ekhono bid hoy nai","Ekhono bid hoy nai","Abhi bid nahi hui"))+'</p>';
 if(a.status==="open"){
  var next=Math.max(a.bid+Math.max(1000,Math.round(lot.base*0.1)),lot.base);
  auc+='<div class="blRow">'+
   btn('data-bl="bid" data-amt="'+next+'"',"🦁 "+L("Bid ","Bid ","Bid ")+fmt(next),"green",S.balance<next)+
   btn('data-bl="bid" data-amt="'+Math.round(next*1.5)+'"',"🔥 "+L("Big Bid ","Boro Bid ","Badi Bid ")+fmt(Math.round(next*1.5)),"",S.balance<Math.round(next*1.5))+
   btn('data-bl="gop" data-amt="'+Math.max(next*2,lot.base*2)+'"',"👑 'Gop Gop Dollars!' "+fmt(Math.max(next*2,lot.base*2)),"gold",S.balance<Math.max(next*2,lot.base*2))+
   btn('data-bl="walk"',"😌 "+L("Walk Away (Respect +1)","Chole Jao (Respect +1)","Chale Jao (Respect +1)"))+'</div>'+
   '<p class="blSmall">'+L("Money is charged only if you win. A guard team can scare rivals early (power ",
     "Bid jitle tobei taka katbe. Guard team thakle rival agei voy pete pare (power ",
     "Bid jeetne par hi paisa katega. Guard team ho to rival pehle dar sakta hai (power ")+teamPower()+').</p>';
 }else if(a.status==="won-pending"){
  auc+='<div class="blRow">'+btn('data-bl="claimwin"',"🏆 "+L("Pay & Take It: ","Taka Diye Nao: ","Paisa Dekar Lo: ")+fmt(a.bid),"gold",S.balance<a.bid)+'</div>';
 }else{
  auc+='<p><b>'+(a.status==="won"?"🏆 "+L("Won today! Kal notun lot asbe.","Ajke jita hoise! Kal notun lot asbe.","Aaj jeeta! Kal naya lot aayega.")
    :"😌 "+L("Ajker auction sesh. Kal notun lot.","Ajker auction sesh. Kal notun lot.","Aaj ka auction khatam. Kal naya lot."))+'</b></p>';
 }
 if(a.log.length)auc+='<div class="blLog">'+a.log.map(function(x){return "<div>"+x+"</div>";}).join("")+'</div>';
 html+=card("🔨 "+L("Auction House — Bid Against Rivals","Auction House — Rival er Sathe Bid","Auction House — Rival ke Saath Bid"),auc);

 /* Boss Entry */
 var ent='<p>'+entry.icon+' <b>'+pick(entry.title)+'</b></p><p>'+pick(entry.scene)+'</p>';
 if(b.entryDay===S.day)ent+='<p><b>✅ '+L("Ajker entry sesh. Kal notun scene.","Ajker entry sesh. Kal notun scene.","Aaj ki entry khatam. Kal naya scene.")+'</b></p>';
 else ent+='<div class="blCol">'+entry.choices.map(function(c,i){
   var cost=c.cost>=1000000000?c.cost:Math.round(c.cost*(0.6+lvl()*0.4));
   var lock=c.minLvl&&lvl()<c.minLvl;
   return btn('data-bl="entry" data-i="'+i+'"',pick(c.line)+
     (cost?" · "+fmt(cost):" · "+L("Free","Free","Free"))+
     ' · Fame +'+c.fame+' · Respect +'+c.respect+(lock?" 🔒 Lv"+c.minLvl:""),
     i===0?"green":"",lock||S.balance<cost);}).join("")+'</div>'+
  '<p class="blSmall">'+L("With a guard team, paid entries get Fame +2 bonus.","Guard team thakle paid entry te Fame +2 bonus.","Guard team ho to paid entry par Fame +2 bonus.")+'</p>';
 html+=card("🎬 "+L("Boss Entry — Dialogue Choice","Boss Entry — Dialogue Choice","Boss Entry — Dialogue Choice"),ent);

 /* Bodyguard team */
 var team='<p>🛡️ '+L("Team power","Team power","Team power")+': <b>'+teamPower()+'</b> · '+
  L("Daily salary","Daily salary","Daily salary")+': <b>'+fmt(teamSalary())+'</b></p><div class="blGrid">'+
  GUARD_TEAM.map(function(g){
   var own=b.team[g.id]||0;
   return '<div class="blItem"><div class="blIcon">'+g.icon+'</div><b>'+pick(g.name)+'</b>'+
    '<p>'+pick(g.desc)+'</p><p>'+L("Ache","Ache","Hai")+': '+own+'/'+g.max+' · Power +'+g.power+
    ' · '+L("Salary","Salary","Salary")+' '+fmt(g.salary)+'/'+L("day","din","din")+'</p>'+
    btn('data-bl="guard" data-id="'+g.id+'"',own>=g.max?"✅ Full":"➕ "+L("Hire ","Nao ","Rakho ")+fmt(g.price),
      "green",own>=g.max||S.balance<g.price)+'</div>';}).join("")+'</div>';
 if(teamCount()>0)team+='<div class="blRow">'+btn('data-bl="salary"',
   b.payDay===S.day?"✅ "+L("Salary paid today","Ajker salary dewa hoise","Aaj ki salary di gayi")
   :"💸 "+L("Pay Team Salary: ","Team Salary Dao: ","Team Salary Do: ")+fmt(teamSalary())+" (Respect +2)",
   "gold",b.payDay===S.day||S.balance<teamSalary())+'</div>'+
   '<p class="blSmall">'+L("Skip salary and Respect drops -2 next day.","Salary na dile porer din Respect -2.","Salary na do to agle din Izzat -2.")+'</p>';
 html+=card("🕶️ "+L("Bodyguard Team","Bodyguard Team","Bodyguard Team"),team);

 /* Palace + Garage collection */
 var pal='<div class="blGrid">'+PALACES.map(function(p){
   var own=!!b.palaces[p.id];
   return '<div class="blItem'+(own?" owned":"")+'"><div class="blIcon">'+p.icon+'</div><b>'+pick(p.name)+'</b>'+
    '<p>'+pick(p.desc)+'</p><p>'+L("Daily bhara","Daily bhara","Daily kiraya")+' '+fmt(p.rent)+' · Fame +'+p.fame+'</p>'+
    btn('data-bl="palace" data-id="'+p.id+'"',own?"✅ "+L("Yours","Tomar","Tumhara"):L("Buy ","Kino ","Kharido ")+fmt(p.price),
      own?"":"gold",own||S.balance<p.price)+'</div>';}).join("")+'</div>'+
  '<h4>🚗 '+L("Garage Collection Goal","Garage Collection Goal","Garage Collection Goal")+
  ' — '+cnt(S.cars)+' '+L("cars","gari","car")+'</h4><div class="blRow">'+
  GARAGE_GOALS.map(function(g){
   var done=cnt(S.cars)>=g,claimed=b.garageClaimed[g];
   return btn('data-bl="garage" data-goal="'+g+'"',
     (claimed?"✅ ":done?"🎁 ":"🔒 ")+g+" "+L("cars","gari","car")+" · Fame +"+(g*2),
     done&&!claimed?"green":"",!done||claimed);}).join("")+'</div>'+
  '<p class="blSmall">'+L("Mot collection (auction + palace + gari): ","Mot collection (auction + palace + gari): ","Kul collection (auction + palace + car): ")+
  '<b>'+collectionCount()+'</b>'+(cnt(b.won)?" · 🏆 "+Object.keys(b.won).map(function(k){
    var l=lotById(k);return l?l.icon+" "+pick(l.name)+(b.won[k]>1?" ×"+b.won[k]:""):k;}).join(", "):"")+'</p>';
 html+=card("🏰 "+L("Palace & Garage Collection","Palace & Garage Collection","Palace & Garage Collection"),pal);

 /* Helicopter */
 var heli='<p>'+L("Throw money from the helicopter — the whole city will see, fame will rise. But the money never comes back, Boss!",
   "Helicopter theke taka uriye dao — puro sohor dekhbe, fame barbe. Kintu taka ferot asbe na, Boss!",
   "Helicopter se paisa udao — poora sheher dekhega, fame badhega. Lekin paisa wapas nahi aayega, Boss!")+'</p>';
 if(b.heliDay===S.day)heli+='<p><b>✅ '+L("Ajke helicopter ghure geche. Kal abar.","Ajke helicopter ghure geche. Kal abar.","Aaj helicopter ghoom gaya. Kal phir.")+'</b></p>';
 else heli+='<div class="blRow">'+HELI.map(function(h){
   return btn('data-bl="heli" data-id="'+h.id+'"',h.icon+" "+pick(h.name)+" · "+fmt(h.cost)+" · Fame +"+h.fame,
     "gold",S.balance<h.cost);}).join("")+'</div>';
 html+=card("🚁 "+L("Helicopter Money Throw","Helicopter Taka Ura","Helicopter Paisa Udana"),heli);

 /* Family drama */
 var fam='<p>'+drama.icon+' <b>'+pick(drama.title)+'</b></p><p>'+pick(drama.scene)+'</p>'+
  '<p>❤️ '+L("Poribarer khushi","Poribarer khushi","Parivar ki khushi")+': <b>'+
  Math.round(S.familyHappy!==undefined?S.familyHappy:S.happiness||0)+'%</b></p>';
 if(b.dramaDay===S.day)fam+='<p><b>✅ '+L("Ajker poribarer siddhanto newa hoise.","Ajker poribarer siddhanto newa hoise.","Aaj ka parivar faisla ho gaya.")+'</b></p>';
 else fam+='<div class="blCol">'+
  btn('data-bl="drama" data-kind="full"',"❤️ "+L("Full dao: ","Puro dao: ","Poora do: ")+fmt(dramaFull)+" · "+L("Family happy +8, Respect +4","Poribar khushi +8, Respect +4","Parivar khush +8, Izzat +4"),"green",S.balance<dramaFull)+
  btn('data-bl="drama" data-kind="half"',"🤝 "+L("Half dao: ","Ordhek dao: ","Aadha do: ")+fmt(Math.round(dramaFull/2))+" · "+L("Family happy +3","Poribar khushi +3","Parivar khush +3"),"",S.balance<Math.round(dramaFull/2))+
  btn('data-bl="drama" data-kind="refuse"',"😔 "+L("Ekhon na (taka bachbe, poribar dukkho pabe)","Ekhon na (taka bachbe, poribar dukkho pabe)","Abhi nahi (paisa bachega, parivar dukhi hoga)"))+'</div>';
 html+=card("👨‍👩‍👧 "+L("Family Drama — One Choice a Day","Family Drama — Protidin Ekta Siddhanto","Family Drama — Har Din Ek Faisla"),fam);

 if(b.log.length)html+=card("📰 "+L("Boss Life News","Boss Life News","Boss Life News"),
  '<div class="blLog">'+b.log.map(function(x){return "<div>"+x+"</div>";}).join("")+'</div>');

 if(panel.innerHTML!==html){panel.innerHTML=html;bind(panel);}
}
function bind(panel){
 panel.querySelectorAll("[data-bl]").forEach(function(el){
  el.onclick=function(){
   var k=el.getAttribute("data-bl");
   if(k==="bid")bid(parseInt(el.getAttribute("data-amt"),10),false);
   else if(k==="gop")bid(parseInt(el.getAttribute("data-amt"),10),true);
   else if(k==="claimwin")claimWin();
   else if(k==="walk")walkAway();
   else if(k==="entry")doEntry(parseInt(el.getAttribute("data-i"),10));
   else if(k==="drama")doDrama(el.getAttribute("data-kind"));
   else if(k==="heli")doHeli(el.getAttribute("data-id"));
   else if(k==="guard")hireGuard(el.getAttribute("data-id"));
   else if(k==="salary")paySalary();
   else if(k==="palace")buyPalace(el.getAttribute("data-id"));
   else if(k==="sponsor")claimSponsor();
   else if(k==="garage")claimGarage(parseInt(el.getAttribute("data-goal"),10));
  };});
}
function renderStrip(b){
 var home=document.getElementById("panel-home");if(!home)return;
 var strip=document.getElementById("bossStrip");
 if(!strip){strip=document.createElement("button");strip.id="bossStrip";home.appendChild(strip);
  strip.onclick=function(){var t=document.querySelector('.tab-btn[data-tab="bosslife"]');if(t)t.click();
   window.scrollTo({top:0,behavior:"smooth"});};}
 var txt="👑 "+L("Boss Life","Boss Life","Boss Life")+" · 🌟 Fame "+b.fame+" · 🙏 Respect "+b.respect+
  " · 🔨 "+L("Auction / Entry / Palace","Auction / Entry / Palace","Auction / Entry / Palace")+" ➡️";
 if(strip.textContent!==txt)strip.textContent=txt;
}
function makePanel(){
 if(document.getElementById("panel-bosslife"))return;
 var nav=document.querySelector(".tabs");if(!nav)return;
 var btn=document.createElement("button");btn.className="tab-btn";
 btn.setAttribute("data-tab","bosslife");btn.textContent="👑 Boss Life";nav.appendChild(btn);
 var sec=document.createElement("section");sec.className="panel";sec.id="panel-bosslife";
 var after=document.getElementById("panel-boss");
 if(after&&after.parentNode)after.parentNode.insertBefore(sec,after.nextSibling);
 else{var wrap=document.querySelector(".wrap");if(wrap)wrap.appendChild(sec);}
 btn.onclick=function(){
  document.querySelectorAll(".tab-btn").forEach(function(x){x.classList.remove("active");});
  document.querySelectorAll(".panel").forEach(function(p){p.classList.remove("active");});
  btn.classList.add("active");sec.classList.add("active");render();
  window.scrollTo({top:0,behavior:"smooth"});
  document.querySelectorAll("#bottomNav button").forEach(function(x){x.classList.remove("on");});};
}
makePanel();
var _raBL=window.renderAll;
window.renderAll=function(p){_raBL(p);setTimeout(render,70);};
setInterval(function(){makePanel();
 var p=document.getElementById("panel-bosslife");
 if(p&&p.classList.contains("active"))render();
 else if(typeof S!=="undefined"&&S){var b=ensure();if(b)renderStrip(b);}},2500);
setTimeout(render,900);
window.SHERU_BOSS_LIFE={render:render,ensure:ensure,
 state:function(){return typeof S!=="undefined"&&S?S.bossLife:null;}};
})();
